import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "../test-utils";
import UserProfilePage from "../pages/UserProfilePage";
import type { PublicProfile } from "../types";

let mockProfile: PublicProfile | undefined;
let mockError: unknown;
vi.mock("../slices/usersApiSlice", () => ({
	useGetPublicProfileQuery: () => ({ data: mockProfile, isLoading: false, error: mockError })
}));

const mockSend = vi.fn();
const mockAccept = vi.fn();
const mockCancel = vi.fn();
const mockRemove = vi.fn();
vi.mock("../slices/friendsApiSlice", () => ({
	useSendFriendRequestMutation: () => [mockSend, { isLoading: false }],
	useAcceptFriendRequestMutation: () => [mockAccept],
	useDeclineFriendRequestMutation: () => [vi.fn()],
	useCancelFriendRequestMutation: () => [mockCancel],
	useRemoveFriendMutation: () => [mockRemove]
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
	...(await vi.importActual<typeof import("react-router-dom")>("react-router-dom")),
	useNavigate: () => mockNavigate
}));

const ok = () => ({ unwrap: () => Promise.resolve({}) });

function profile(overrides: Partial<PublicProfile>): PublicProfile {
	return {
		_id: "m",
		displayName: "Jiwoo",
		visibility: "Public",
		relationship: "none",
		memberSince: "2026-06-15T12:00:00.000Z",
		details: { fullName: "Jiwoo Kim", bio: "Rhythm games", location: "Singapore" },
		...overrides
	};
}

async function renderProfile() {
	await act(async () => {
		renderWithProviders(
			<Routes>
				<Route path="/u/:displayName" element={<UserProfilePage />} />
			</Routes>,
			{ route: "/u/Jiwoo" }
		);
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	mockError = undefined;
	[mockSend, mockAccept, mockCancel, mockRemove].forEach((m) => m.mockReturnValue(ok()));
});

describe("UserProfilePage", () => {
	test("shows details when visible, and lets you add a stranger as a friend", async () => {
		mockProfile = profile({});
		await renderProfile();

		expect(screen.getByRole("heading", { name: "Jiwoo" })).toBeInTheDocument();
		expect(screen.getByText("Jiwoo Kim")).toBeInTheDocument();
		expect(screen.getByText("Member since June 2026")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: /add friend/i }));
		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("Jiwoo"));
	});

	test("explains hidden details for Friends Only and Private profiles", async () => {
		mockProfile = profile({ visibility: "Friends Only", details: null });
		await renderProfile();
		expect(screen.getByText("Only Jiwoo's friends can see their details.")).toBeInTheDocument();
	});

	test("friends can message (opening the chat) or remove after confirming", async () => {
		mockProfile = profile({ relationship: "friends" });
		await renderProfile();

		fireEvent.click(screen.getByRole("button", { name: /message/i }));
		expect(mockNavigate).toHaveBeenCalledWith("/chat", { state: { openDirect: "Jiwoo" } });

		fireEvent.click(screen.getByRole("button", { name: "Remove Jiwoo from friends" }));
		fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
		await waitFor(() => expect(mockRemove).toHaveBeenCalledWith("m"));
	});

	test("pending requests can be accepted or cancelled", async () => {
		mockProfile = profile({ relationship: "incoming", requestId: "r1" });
		await renderProfile();
		expect(screen.getByText("Jiwoo sent you a friend request")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: /accept request/i }));
		await waitFor(() => expect(mockAccept).toHaveBeenCalledWith("r1"));
	});

	test("unknown users show a not-found page", async () => {
		mockProfile = undefined;
		mockError = { status: 404 };
		await renderProfile();
		expect(screen.getByRole("heading", { name: "User not found" })).toBeInTheDocument();
	});
});
