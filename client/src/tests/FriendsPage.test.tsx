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

const mockAllUsers = [
	{ _id: "a", displayName: "alice" },
	{ _id: "b", displayName: "bob" },
	{ _id: "c", displayName: "carol" },
	{ _id: "d", displayName: "dave" },
	{ _id: "e", displayName: "erin" }
];
jest.mock("../slices/usersApiSlice", () => ({
	useGetAllUsersQuery: () => ({ data: mockAllUsers })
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

	test("suggests only people you aren't already connected to", async () => {
		await renderFriends();
		const options = [...document.querySelectorAll("#friend-suggestions option")].map(
			(o) => (o as HTMLOptionElement).value
		);
		expect(options).toEqual(["erin"]);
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

	test("sending a request clears the field and confirms", async () => {
		mockSend.mockReturnValue(ok({ status: "pending", user: { _id: "e", displayName: "erin" } }));
		await renderFriends();

		const input = screen.getByRole("combobox", { name: "Display name" });
		fireEvent.change(input, { target: { value: "  erin " } });
		fireEvent.click(screen.getByRole("button", { name: /send request/i }));

		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("erin"));
		expect(toast.success).toHaveBeenCalledWith("Friend request sent to erin");
		expect(input).toHaveValue("");
	});

	test("a rejected request shows the server's reason next to the field", async () => {
		mockSend.mockReturnValue(fail("User not found"));
		await renderFriends();

		const input = screen.getByRole("combobox", { name: "Display name" });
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
