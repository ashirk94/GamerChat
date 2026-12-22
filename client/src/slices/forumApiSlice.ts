import { apiSlice } from "./apiSlice";
import type {
	ForumPlayer,
	ForumPostFilters,
	ForumPostsResponse,
	ForumThread,
	NewForumPost,
	PlayerFilters
} from "../types";

const FORUM_URL = "/forum";

/** Drops empty filters so they don't appear in the query string. */
function toParams(filters: object): Record<string, string> {
	return Object.fromEntries(
		Object.entries(filters)
			.filter(([, value]) => value !== undefined && value !== "" && value !== null)
			.map(([key, value]) => [key, String(value)])
	);
}

export const forumApiSlice = apiSlice.injectEndpoints({
	endpoints: (builder) => ({
		getForumPosts: builder.query<ForumPostsResponse, ForumPostFilters>({
			query: (filters) => ({ url: `${FORUM_URL}/posts`, params: toParams(filters) }),
			providesTags: ["Forum"]
		}),
		getForumPost: builder.query<ForumThread, string>({
			query: (postId) => `${FORUM_URL}/posts/${postId}`,
			providesTags: ["Forum"]
		}),
		createForumPost: builder.mutation<{ _id: string }, NewForumPost>({
			query: (body) => ({ url: `${FORUM_URL}/posts`, method: "POST", body }),
			invalidatesTags: ["Forum"]
		}),
		deleteForumPost: builder.mutation<{ status: string }, string>({
			query: (postId) => ({ url: `${FORUM_URL}/posts/${postId}`, method: "DELETE" }),
			invalidatesTags: ["Forum"]
		}),
		createForumReply: builder.mutation<{ _id: string }, { postId: string; body: string }>({
			query: ({ postId, body }) => ({
				url: `${FORUM_URL}/posts/${postId}/replies`,
				method: "POST",
				body: { body }
			}),
			invalidatesTags: ["Forum"]
		}),
		deleteForumReply: builder.mutation<{ status: string }, { postId: string; replyId: string }>({
			query: ({ postId, replyId }) => ({
				url: `${FORUM_URL}/posts/${postId}/replies/${replyId}`,
				method: "DELETE"
			}),
			invalidatesTags: ["Forum"]
		}),
		getForumPlayers: builder.query<ForumPlayer[], PlayerFilters>({
			query: (filters) => ({ url: `${FORUM_URL}/players`, params: toParams(filters) }),
			providesTags: ["Forum"]
		})
	})
});

export const {
	useGetForumPostsQuery,
	useGetForumPostQuery,
	useCreateForumPostMutation,
	useDeleteForumPostMutation,
	useCreateForumReplyMutation,
	useDeleteForumReplyMutation,
	useGetForumPlayersQuery
} = forumApiSlice;
