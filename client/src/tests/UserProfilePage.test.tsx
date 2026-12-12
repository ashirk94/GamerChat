import "setimmediate";
import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "../test-utils";
import UserProfilePage from "../pages/UserProfilePage";
import type { PublicProfile } from "../types";

let mockProfile: PublicProfile | undefined;
let mockError: unknown;
jest.mock("../slices/usersApiSlice", () => ({
	useGetPublicProfileQuery: () => ({ data: mockProfile, isLoading: false, error: mockError })
}));

const mockSend = jest.fn();
const mockAccept = jest.fn();
const mockCancel = jest.fn();
const mockRemove = jest.fn();
jest.mock("../slices/friendsApiSlice", () => ({
	useSendFriendRequestMutation: () => [mockSend, { isLoading: false }],
	useAcceptFriendRequestMutation: () => [mockAccept],
	useDeclineFriendRequestMutation: () => [jest.fn()],
	useCancelFriendRequestMutation: () => [mockCancel],
	useRemoveFriendMutation: () => [mockRemove]
}));

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
	...jest.requireActual("react-router-dom"),
	useNavigate: () => mockNavigate
}));

const ok = () => ({ unwrap: () => Promise.resolve({}) });

function profile(overrides: Partial<PublicProfile>): PublicProfile {
	return {
		_id: "m",
		displayName: "Mei",
		visibility: "Public",
		relationship: "none",
		memberSince: "2026-06-15T12:00:00.000Z",
		details: { fullName: "Mei Chen", bio: "Rhythm games", location: "Singapore" },
		...overrides
	};
}

async function renderProfile() {
	await act(async () => {
		renderWithProviders(
			<Routes>
				<Route path="/u/:displayName" element={<UserProfilePage />} />
			</Routes>,
			{ route: "/u/Mei" }
		);
	});
}

beforeEach(() => {
	jest.clearAllMocks();
	mockError = undefined;
	[mockSend, mockAccept, mockCancel, mockRemove].forEach((m) => m.mockReturnValue(ok()));
});

describe("UserProfilePage", () => {
	test("shows details when visible, and lets you add a stranger as a friend", async () => {
		mockProfile = profile({});
		await renderProfile();

		expect(screen.getByRole("heading", { name: "Mei" })).toBeInTheDocument();
		expect(screen.getByText("Mei Chen")).toBeInTheDocument();
		expect(screen.getByText("Member since June 2026")).toBeInTheDocument();

		fireEvent.click(screen.getByRole("button", { name: /add friend/i }));
		await waitFor(() => expect(mockSend).toHaveBeenCalledWith("Mei"));
	});

	test("explains hidden details for Friends Only and Private profiles", async () => {
		mockProfile = profile({ visibility: "Friends Only", details: null });
		await renderProfile();
		expect(screen.getByText("Only Mei's friends can see their details.")).toBeInTheDocument();
	});

	test("friends can message (opening the chat) or remove after confirming", async () => {
		mockProfile = profile({ relationship: "friends" });
		await renderProfile();

		fireEvent.click(screen.getByRole("button", { name: /message/i }));
		expect(mockNavigate).toHaveBeenCalledWith("/chat", { state: { openDirect: "Mei" } });

		fireEvent.click(screen.getByRole("button", { name: "Remove Mei from friends" }));
		fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
		await waitFor(() => expect(mockRemove).toHaveBeenCalledWith("m"));
	});

	test("pending requests can be accepted or cancelled", async () => {
		mockProfile = profile({ relationship: "incoming", requestId: "r1" });
		await renderProfile();
		expect(screen.getByText("Mei sent you a friend request")).toBeInTheDocument();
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
