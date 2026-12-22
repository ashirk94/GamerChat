import "setimmediate";
import { screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { toast } from "react-toastify";
import { renderWithProviders } from "../test-utils";
import FriendsPage from "../pages/FriendsPage";
import type { FriendsResponse, UserInfo } from "../types";

// --- Mocks -------------------------------------------------------------------
const mockSend = jest.fn();
const mockAccept = jest.fn();
const mockDecline = jest.fn();
const mockCancel = jest.fn();
const mockRemove = jest.fn();
let mockFriendsData: FriendsResponse;

jest.mock("../slices/friendsApiSlice", () => ({
	useGetFriendsQuery: () => ({ data: mockFriendsData, isLoading: false, error: undefined }),
	useSendFriendRequestMutation: () => [mockSend, { isLoading: false }],
	useAcceptFriendRequestMutation: () => [mockAccept],
	useDeclineFriendRequestMutation: () => [mockDecline],
	useCancelFriendRequestMutation: () => [mockCancel],
	useRemoveFriendMutation: () => [mockRemove]
}));

const mockSearch = jest.fn();
let mockSearchResults: { _id: string; displayName: string; username: string | null }[] = [];
jest.mock("../slices/usersApiSlice", () => ({
	useSearchUsersQuery: (q: string, options?: { skip?: boolean }) => {
		mockSearch(q, options);
		return { data: options?.skip ? undefined : mockSearchResults, isFetching: false };
	},
	useGetUserProfileQuery: () => ({
		data: { _id: "a", email: "alice@demo.test", displayName: "alice", username: "alice", friendCode: "AB3D-7KQ2" }
	}),
	useResetFriendCodeMutation: () => [jest.fn(), { isLoading: false }]
}));

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
	...jest.requireActual("react-router-dom"),
	useNavigate: () => mockNavigate
}));

// --- Fixtures ----------------------------------------------------------------
const alice: UserInfo = { _id: "a", email: "alice@demo.test", displayName: "alice" };
const ok = (value: unknown = {}) => ({ unwrap: () => Promise.resolve(value) });
const fail = (message: string) => ({ unwrap: () => Promise.reject({ data: { message } }) });

beforeEach(() => {
	jest.clearAllMocks();
	mockSearchResults = [];
	mockFriendsData = {
		friends: [{ _id: "b", displayName: "bob", friendsSince: "2026-11-15T12:00:00.000Z" }],
		incoming: [{ requestId: "r1", user: { _id: "c", displayName: "carol" } }],
		outgoing: [{ requestId: "r2", user: { _id: "d", displayName: "dave" } }]
	};
});

async function renderFriends() {
	await act(async () => {
		renderWithProviders(<FriendsPage />, {
			preloadedState: { auth: { userInfo: alice, token: null, profile: null } }
		});
	});
}

const rowFor = (name: string) => screen.getByText(name).closest("li")! as HTMLElement;

// --- Tests -------------------------------------------------------------------
describe("FriendsPage", () => {
	test("lists friends, incoming requests, and sent requests", async () => {
		await renderFriends();

		expect(screen.getByText("1 friend · 1 waiting for your reply")).toBeInTheDocument();
		expect(within(rowFor("bob")).getByText("Friends since Nov 2026")).toBeInTheDocument();
		expect(within(rowFor("carol")).getByText("Wants to be your friend")).toBeInTheDocument();
		expect(within(rowFor("dave")).getByText("Request sent")).toBeInTheDocument();
	});

	test("shows your friend code", async () => {
		await renderFriends();
		expect(screen.getByText("AB3D-7KQ2")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "@alice" })).toBeInTheDocument();
	});

	test("matching profiles pop up as you type, marking people you're already connected to", async () => {
		mockSearchResults = [
			{ _id: "e", displayName: "erin", username: "erin_plays" },
			{ _id: "b", displayName: "bob", username: "bob" }
		];
		await renderFriends();

		fireEvent.change(screen.getByRole("combobox"), { target: { value: "@e" } });
		const list = await screen.findByRole("listbox", { name: "Matching people" });
		await waitFor(() => expect(mockSearch).toHaveBeenCalledWith("e", { skip: false }));

		const [erin, bob] = within(list).getAllByRole("option");
		expect(erin).toHaveTextContent("erin@erin_playsAdd");
		expect(bob).toHaveTextContent("Friends");
		expect(bob).toHaveAttribute("aria-disabled", "true");
	});

	test("picking a result sends a request to their username", async () => {
		mockSearchResults = [{ _id: "e", displayName: "erin", username: "erin_plays" }];
		mockSend.mockReturnValue(ok({ status: "pending", user: { _id: "e", displayName: "erin" } }));
		await renderFriends();

		fireEvent.change(screen.getByRole("combobox"), { target: { value: "er" } });
		fireEvent.click(await screen.findByRole("option", { name: /erin/ }));

		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("erin_plays"));
		expect(toast.success).toHaveBeenCalledWith("Friend request sent to erin");
	});

	test("arrow keys and Enter choose a result", async () => {
		mockSearchResults = [
			{ _id: "e", displayName: "erin", username: "erin" },
			{ _id: "f", displayName: "eve", username: "eve" }
		];
		mockSend.mockReturnValue(ok({ status: "pending", user: { _id: "f", displayName: "eve" } }));
		await renderFriends();

		const input = screen.getByRole("combobox");
		fireEvent.change(input, { target: { value: "e" } });
		await screen.findByRole("listbox");
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.keyDown(input, { key: "ArrowDown" });
		fireEvent.submit(input.closest("form")!);

		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("eve"));
	});

	test("accepting, declining, and cancelling call the right endpoints", async () => {
		mockAccept.mockReturnValue(ok());
		mockDecline.mockReturnValue(ok());
		mockCancel.mockReturnValue(ok());
		await renderFriends();

		fireEvent.click(within(rowFor("carol")).getByRole("button", { name: /accept/i }));
		await waitFor(() => expect(mockAccept).toHaveBeenCalledWith("r1"));
		expect(toast.success).toHaveBeenCalledWith("You and carol are now friends");

		fireEvent.click(within(rowFor("carol")).getByRole("button", { name: "Decline" }));
		await waitFor(() => expect(mockDecline).toHaveBeenCalledWith("r1"));

		fireEvent.click(screen.getByRole("button", { name: "Cancel request to dave" }));
		await waitFor(() => expect(mockCancel).toHaveBeenCalledWith("r2"));
	});

	test("entering a friend code and sending clears the field and confirms", async () => {
		mockSend.mockReturnValue(ok({ status: "pending", user: { _id: "e", displayName: "erin" } }));
		await renderFriends();

		const input = screen.getByRole("combobox");
		fireEvent.change(input, { target: { value: "  KW8M-3EVC " } });
		fireEvent.click(screen.getByRole("button", { name: /send request/i }));

		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("KW8M-3EVC"));
		expect(toast.success).toHaveBeenCalledWith("Friend request sent to erin");
		expect(input).toHaveValue("");
	});

	test("a rejected request shows the server's reason next to the field", async () => {
		mockSend.mockReturnValue(fail("User not found"));
		await renderFriends();

		const input = screen.getByRole("combobox");
		fireEvent.change(input, { target: { value: "nobody" } });
		fireEvent.click(screen.getByRole("button", { name: /send request/i }));

		expect(await screen.findByRole("alert")).toHaveTextContent("User not found");
		expect(input).toHaveValue("nobody");
	});

	test("removing a friend asks for confirmation first", async () => {
		mockRemove.mockReturnValue(ok());
		await renderFriends();

		fireEvent.click(screen.getByRole("button", { name: "Remove bob" }));
		expect(mockRemove).not.toHaveBeenCalled();

		fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
		await waitFor(() => expect(mockRemove).toHaveBeenCalledWith("b"));
	});

	test("Message opens a direct chat with that friend", async () => {
		await renderFriends();
		fireEvent.click(screen.getByRole("button", { name: "Message bob" }));
		expect(mockNavigate).toHaveBeenCalledWith("/chat", { state: { openDirect: "bob" } });
	});

	test("shows an empty state with no friends", async () => {
		mockFriendsData = { friends: [], incoming: [], outgoing: [] };
		await renderFriends();
		expect(screen.getByText("No friends yet. Send a request above to get started.")).toBeInTheDocument();
		expect(screen.queryByText("Requests")).not.toBeInTheDocument();
	});
});
