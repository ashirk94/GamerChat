import "setimmediate";
import fetchMock from "jest-fetch-mock";
import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { renderWithProviders } from "../test-utils";
import ChatPage from "../pages/ChatPage";
import { useSocketEvent } from "../hooks/useSocket";
import type { ChatMessage, Group, UserInfo } from "../types";

window.HTMLElement.prototype.scrollIntoView = jest.fn();

// --- Mocks -------------------------------------------------------------------
// The socket hook is replaced so tests can deliver "live" messages directly.
jest.mock("../hooks/useSocket", () => ({ useSocketEvent: jest.fn() }));

// Stable references: the page's effects depend on these, so new objects on
// every render would cause refetch loops in the test.
const mockRefetch = jest.fn();
const mockGroups: Group[] = [{ _id: "g1", name: "Raid Night", users: [] }];
const mockSendMessage = jest.fn();
const mockSendToGroup = jest.fn();
const mockDeleteDirect = jest.fn();
const mockDeleteGroup = jest.fn();

jest.mock("../slices/messagesApiSlice", () => ({
	useGetMessagesQuery: () => ({ data: undefined, refetch: mockRefetch }),
	useSendMessageMutation: () => [mockSendMessage],
	useToggleReactionMutation: () => [jest.fn()],
	useDeleteMessagesMutation: () => [mockDeleteDirect]
}));

// alice's only friend is bob (you can only message friends)
const mockFriends = { friends: [{ _id: "b", displayName: "bob" }], incoming: [], outgoing: [] };
jest.mock("../slices/friendsApiSlice", () => ({
	useGetFriendsQuery: () => ({ data: mockFriends })
}));

jest.mock("../slices/groupsApiSlice", () => ({
	useGetGroupsQuery: () => ({ data: mockGroups, refetch: mockRefetch }),
	useCreateGroupMutation: () => [jest.fn()],
	useSendMessageToGroupMutation: () => [mockSendToGroup],
	useDeleteGroupHistoryMutation: () => [mockDeleteGroup]
}));

// --- Fixtures ----------------------------------------------------------------
const alice: UserInfo = { _id: "a", email: "alice@demo.test", displayName: "alice" };
const now = new Date().toISOString();

const directHistory: ChatMessage[] = [
	{ _id: "m1", sender: "bob", recipient: "alice", text: "hello alice", timestamp: now, seen: true }
];
const groupHistory: ChatMessage[] = [
	{ _id: "gm1", sender: "bob", recipientGroup: "g1", text: "raid at 9", timestamp: now }
];

const resolved = <T,>(value: T) => ({ unwrap: () => Promise.resolve(value) });
const rejected = (error: unknown) => ({ unwrap: () => Promise.reject(error) });

beforeEach(() => {
	jest.clearAllMocks();
	fetchMock.resetMocks();
	fetchMock.mockResponse(async (req) => {
		const url = req.url;
		if (url.endsWith("/api/users")) return JSON.stringify([{ _id: "b", displayName: "bob" }]);
		if (url.endsWith("/api/messages/alice")) return JSON.stringify(directHistory);
		if (url.includes("/api/users/user/")) {
			const name = decodeURIComponent(url.split("/api/users/user/")[1]);
			return JSON.stringify({ _id: name, displayName: name });
		}
		if (url.endsWith("/api/groups/g1/messages")) return JSON.stringify(groupHistory);
		return JSON.stringify({});
	});
});

async function renderChat() {
	await act(async () => {
		renderWithProviders(<ChatPage />, {
			preloadedState: { auth: { userInfo: alice, token: null, profile: null } }
		});
	});
}

async function openDirectChatWithBob() {
	fireEvent.click(await screen.findByRole("button", { name: "bob" }));
	await screen.findByText(/hello alice/);
}

async function openRaidNight() {
	fireEvent.click(await screen.findByRole("button", { name: "Raid Night" }));
	await screen.findByText(/raid at 9/);
}

type MessageHandler = (msg: ChatMessage) => void;

/** The handler ChatPage registered for `event` on its first or latest render. */
function socketHandler(event: string, which: "first" | "latest"): MessageHandler {
	const calls = jest.mocked(useSocketEvent).mock.calls.filter(([name]) => name === event);
	return (which === "first" ? calls[0] : calls[calls.length - 1])[1] as MessageHandler;
}

/** The socket handlers ChatPage registered on its FIRST render. */
function firstRenderSocketHandlers() {
	return {
		onMessage: socketHandler("chat-message", "first"),
		onGroupMessage: socketHandler("group-message", "first")
	};
}

// --- Tests -------------------------------------------------------------------
describe("live messages", () => {
	test("an incoming message for the open chat appears, even via handlers from the first render", async () => {
		await renderChat();
		await openDirectChatWithBob();

		// Handlers captured before the chat was opened must not use stale state
		const { onMessage } = firstRenderSocketHandlers();
		act(() => {
			onMessage({ _id: "m2", sender: "bob", recipient: "alice", text: "live from bob", timestamp: now });
		});

		expect(await screen.findByText(/live from bob/)).toBeInTheDocument();
	});

	test("the same message delivered twice is shown once", async () => {
		await renderChat();
		await openDirectChatWithBob();

		const { onMessage } = firstRenderSocketHandlers();
		const msg = { _id: "m2", sender: "bob", recipient: "alice", text: "only once", timestamp: now };
		act(() => {
			onMessage(msg);
			onMessage(msg);
		});

		await screen.findByText(/only once/);
		expect(screen.getAllByText(/only once/)).toHaveLength(1);
	});

	test("live group messages appear in the open group", async () => {
		await renderChat();
		await openRaidNight();

		const { onGroupMessage } = firstRenderSocketHandlers();
		act(() => {
			onGroupMessage({ _id: "gm2", sender: "bob", recipientGroup: "g1", text: "on my way", timestamp: now });
		});

		expect(await screen.findByText(/on my way/)).toBeInTheDocument();
	});

	test("a message from a group we aren't listed in yet refreshes the group list", async () => {
		await renderChat();
		await openRaidNight();
		mockRefetch.mockClear();

		// Handler from the latest render, which knows the loaded group list
		const onGroupMessage = socketHandler("group-message", "latest");
		act(() => {
			// Known group: no refresh needed
			onGroupMessage({ _id: "gm3", sender: "bob", recipientGroup: "g1", text: "known", timestamp: now });
		});
		expect(mockRefetch).not.toHaveBeenCalled();

		act(() => {
			// Someone just added us to a new group
			onGroupMessage({ _id: "gm4", sender: "carol", recipientGroup: "g2", text: "hi", timestamp: now });
		});
		expect(mockRefetch).toHaveBeenCalled();
	});
});

describe("sending", () => {
	test("a sent message appears once it is saved, and the live echo doesn't duplicate it", async () => {
		const saved = { _id: "m3", sender: "alice", recipient: "bob", text: "hi bob", timestamp: now };
		mockSendMessage.mockReturnValue(resolved(saved));
		await renderChat();
		await openDirectChatWithBob();

		fireEvent.change(screen.getByRole("textbox"), { target: { value: "hi bob" } });
		fireEvent.click(screen.getByRole("button", { name: "Send" }));

		expect(await screen.findByText(/hi bob/)).toBeInTheDocument();
		expect(mockSendMessage).toHaveBeenCalledWith({ text: "hi bob", recipient: "bob" });
		expect(screen.getByRole("textbox")).toHaveValue("");

		// The server also broadcasts the saved copy back to the sender
		act(() => firstRenderSocketHandlers().onMessage(saved));
		expect(screen.getAllByText(/hi bob/)).toHaveLength(1);
	});

	test("a failed send shows the error, keeps the text, and shows nothing as sent", async () => {
		mockSendMessage.mockReturnValue(rejected({ data: { message: "Recipient not found" } }));
		await renderChat();
		await openDirectChatWithBob();

		fireEvent.change(screen.getByRole("textbox"), { target: { value: "lost message" } });
		fireEvent.click(screen.getByRole("button", { name: "Send" }));

		expect(await screen.findByText("Recipient not found")).toBeInTheDocument();
		expect(screen.getByRole("textbox")).toHaveValue("lost message");
		expect(screen.queryByText("lost message")).not.toBeInTheDocument(); // only in the input
	});
});

describe("friends-only messaging", () => {
	test("a conversation with someone who isn't a friend shows why you can't reply", async () => {
		await renderChat();
		// zed messaged alice back when they were friends
		act(() => {
			firstRenderSocketHandlers().onMessage({
				_id: "z1",
				sender: "zed",
				recipient: "alice",
				text: "old message",
				timestamp: now
			});
		});
		fireEvent.click(await screen.findByRole("button", { name: "zed" }));

		expect(await screen.findByText(/You can only message friends/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View zed's profile" })).toHaveAttribute("href", "/u/zed");
		expect(screen.queryByRole("textbox", { name: "Message" })).not.toBeInTheDocument();
	});

	test("friends get the message box", async () => {
		await renderChat();
		await openDirectChatWithBob();
		expect(screen.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
	});
});

describe("deleting a chat", () => {
	async function clickDeleteChat() {
		fireEvent.click(screen.getByRole("button", { name: "Chat options" }));
		fireEvent.click(await screen.findByRole("button", { name: "Delete chat" }));
	}

	test("deleting a group chat calls the group endpoint and clears the view", async () => {
		mockDeleteGroup.mockReturnValue(resolved({}));
		await renderChat();
		await openRaidNight();

		await clickDeleteChat();

		await waitFor(() => expect(screen.queryByText(/raid at 9/)).not.toBeInTheDocument());
		expect(mockDeleteGroup).toHaveBeenCalledWith("g1");
		expect(mockDeleteDirect).not.toHaveBeenCalled();
	});

	test("deleting a direct chat calls the direct endpoint", async () => {
		mockDeleteDirect.mockReturnValue(resolved({}));
		await renderChat();
		await openDirectChatWithBob();

		await clickDeleteChat();

		await waitFor(() => expect(screen.queryByText(/hello alice/)).not.toBeInTheDocument());
		expect(mockDeleteDirect).toHaveBeenCalledWith({ recipient: "bob" });
		expect(mockDeleteGroup).not.toHaveBeenCalled();
	});

	test("a failed delete keeps the chat and shows the error", async () => {
		mockDeleteGroup.mockReturnValue(rejected({ data: { message: "Group not found" } }));
		await renderChat();
		await openRaidNight();

		await clickDeleteChat();

		expect(await screen.findByText("Group not found")).toBeInTheDocument();
		expect(screen.getByText(/raid at 9/)).toBeInTheDocument();
	});
});
