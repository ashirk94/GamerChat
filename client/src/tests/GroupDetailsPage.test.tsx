import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "../test-utils";
import GroupDetailsPage from "../pages/GroupDetailsPage";
import type { GroupDetails, UserInfo } from "../types";

const karim: UserInfo = { _id: "a", email: "karim@demo.test", displayName: "Karim" };
let mockGroup: GroupDetails;

const mockRename = vi.fn();
const mockAdd = vi.fn();
const mockRemove = vi.fn();
const mockLeave = vi.fn();
vi.mock("../slices/groupsApiSlice", () => ({
	useGetGroupDetailsQuery: () => ({ data: mockGroup, isLoading: false, error: undefined }),
	useRenameGroupMutation: () => [mockRename, { isLoading: false }],
	useAddUserToGroupMutation: () => [mockAdd, { isLoading: false }],
	useRemoveGroupMemberMutation: () => [mockRemove],
	useLeaveGroupMutation: () => [mockLeave]
}));

// Karim's friends: Camila (already in the group) and Imani (not yet)
const mockFriends = {
	friends: [
		{ _id: "m", displayName: "Camila" },
		{ _id: "k", displayName: "Imani" }
	],
	incoming: [],
	outgoing: []
};
vi.mock("../slices/friendsApiSlice", () => ({
	useGetFriendsQuery: () => ({ data: mockFriends })
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
	...(await vi.importActual<typeof import("react-router-dom")>("react-router-dom")),
	useNavigate: () => mockNavigate
}));

const ok = (value: unknown = {}) => ({ unwrap: () => Promise.resolve(value) });

async function renderGroup(ownerId: string) {
	mockGroup = {
		_id: "g1",
		name: "Raid Night",
		ownerId,
		members: [
			{ _id: "a", displayName: "Karim" },
			{ _id: "m", displayName: "Camila" }
		]
	};
	await act(async () => {
		renderWithProviders(
			<Routes>
				<Route path="/groups/:groupId" element={<GroupDetailsPage />} />
			</Routes>,
			{
				preloadedState: { auth: { userInfo: karim, token: null, profile: null } },
				route: "/groups/g1"
			}
		);
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	[mockRename, mockAdd, mockRemove, mockLeave].forEach((m) => m.mockReturnValue(ok()));
});

describe("GroupDetailsPage", () => {
	test("the owner can rename the group and remove members", async () => {
		await renderGroup("a");
		expect(screen.getByText("Owner")).toBeInTheDocument();

		const name = screen.getByRole("textbox", { name: "Group name" });
		fireEvent.change(name, { target: { value: "Raid Night 2" } });
		fireEvent.click(screen.getByRole("button", { name: "Save name" }));
		await waitFor(() => expect(mockRename).toHaveBeenCalledWith({ groupId: "g1", name: "Raid Night 2" }));

		fireEvent.click(screen.getByRole("button", { name: "Remove Camila from the group" }));
		await waitFor(() => expect(mockRemove).toHaveBeenCalledWith({ groupId: "g1", userId: "m" }));
	});

	test("other members can't rename or remove anyone", async () => {
		await renderGroup("m");
		expect(screen.queryByRole("textbox", { name: "Group name" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /from the group/ })).not.toBeInTheDocument();
	});

	test("any member can add one of their friends who isn't in the group yet", async () => {
		await renderGroup("m");
		const picker = screen.getByRole("combobox", { name: "Friend to add" });
		const options = [...(picker as HTMLSelectElement).options].map((o) => o.textContent);
		expect(options).toEqual(["Add a friend…", "Imani"]); // Camila is already a member

		fireEvent.change(picker, { target: { value: "k" } });
		fireEvent.click(screen.getByRole("button", { name: "Add" }));
		await waitFor(() => expect(mockAdd).toHaveBeenCalledWith({ id: "g1", data: { userId: "k" } }));
	});

	test("leaving asks first, explains ownership, then returns to chats", async () => {
		await renderGroup("a");
		fireEvent.click(screen.getByRole("button", { name: "Leave group" }));
		expect(await screen.findByText(/ownership will pass to another member/)).toBeInTheDocument();
		expect(mockLeave).not.toHaveBeenCalled();

		const buttons = screen.getAllByRole("button", { name: "Leave group" });
		fireEvent.click(buttons[buttons.length - 1]);
		await waitFor(() => expect(mockLeave).toHaveBeenCalledWith("g1"));
		expect(mockNavigate).toHaveBeenCalledWith("/chat");
	});
});
