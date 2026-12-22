import "setimmediate";
import { screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { renderWithProviders } from "../test-utils";
import ForumPage from "../pages/ForumPage";
import type { ForumPlayer, ForumPostsResponse, UserInfo } from "../types";

// --- Mocks -------------------------------------------------------------------
const mockPostsQuery = jest.fn();
const mockPlayersQuery = jest.fn();
let mockPosts: ForumPostsResponse;
let mockPlayers: ForumPlayer[];

jest.mock("../slices/forumApiSlice", () => ({
	useGetForumPostsQuery: (filters: unknown, options?: { skip?: boolean }) => {
		mockPostsQuery(filters, options);
		return { data: options?.skip ? undefined : mockPosts, isLoading: false, error: undefined };
	},
	useGetForumPlayersQuery: (filters: unknown, options?: { skip?: boolean }) => {
		mockPlayersQuery(filters, options);
		return { data: options?.skip ? undefined : mockPlayers, isLoading: false, error: undefined };
	},
	useCreateForumPostMutation: () => [jest.fn(), { isLoading: false }]
}));

const alice: UserInfo = { _id: "a", email: "alice@demo.test", displayName: "alice" };
const author = { _id: "b", displayName: "bob" };

beforeEach(() => {
	jest.clearAllMocks();
	mockPosts = {
		posts: [
			{
				_id: "p1",
				author,
				title: "Need a healer for raids",
				category: "looking-for-group",
				game: "Aetherfall",
				genres: ["MMO"],
				skillLevel: "Intermediate",
				replyCount: 2,
				lastActivityAt: new Date().toISOString()
			}
		],
		total: 1,
		page: 1,
		pages: 1
	};
	mockPlayers = [
		{ _id: "b", displayName: "bob", skillLevel: "Competitive", genres: ["Shooter"] },
		{ _id: "c", displayName: "carol", skillLevel: "Beginner", genres: ["RPG", "Strategy"] },
		{ _id: "d", displayName: "dave", skillLevel: null, genres: ["Horror"] }
	];
});

async function renderForum() {
	await act(async () => {
		renderWithProviders(<ForumPage />, {
			preloadedState: { auth: { userInfo: alice, token: null, profile: null } }
		});
	});
}

test("lists threads with their category, skill level, and game types", async () => {
	await renderForum();
	const row = screen.getByRole("link", { name: /Need a healer for raids/ });
	expect(within(row).getByText("Looking for group")).toBeInTheDocument();
	expect(within(row).getByText("Intermediate")).toBeInTheDocument();
	expect(within(row).getByText("MMO")).toBeInTheDocument();
	expect(row).toHaveAttribute("href", "/forum/p1");
	expect(screen.getByText("2")).toBeInTheDocument();
});

test("filters send the chosen category, skill level, and genre to the API", async () => {
	await renderForum();
	fireEvent.click(screen.getByRole("button", { name: "Game talk" }));
	fireEvent.change(screen.getByLabelText("Skill level"), { target: { value: "Advanced" } });
	fireEvent.change(screen.getByLabelText("Type of game"), { target: { value: "Fighting" } });

	await waitFor(() =>
		expect(mockPostsQuery).toHaveBeenLastCalledWith(
			expect.objectContaining({ category: "game-talk", skill: "Advanced", genre: "Fighting", page: 1 }),
			expect.anything()
		)
	);
});

test("the Players tab groups people under their skill level", async () => {
	await renderForum();
	fireEvent.click(screen.getByRole("tab", { name: /Players/ }));

	const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
	expect(headings).toEqual(["Beginner 1", "Competitive 1", "No skill level set 1"]);
	const carol = screen.getByRole("link", { name: /carol/ });
	expect(carol).toHaveAttribute("href", "/u/carol");
	expect(within(carol).getByText("Strategy")).toBeInTheDocument();
});

test("shows an empty state when nothing matches", async () => {
	mockPosts = { posts: [], total: 0, page: 1, pages: 1 };
	await renderForum();
	expect(screen.getByText("No posts yet. Start the first one!")).toBeInTheDocument();
});
