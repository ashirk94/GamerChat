import { apiSlice } from "./apiSlice";
import type { FriendsResponse, UserSummary } from "../types";

const FRIENDS_URL = "/friends";

export interface SendFriendRequestResponse {
	status: "pending" | "accepted";
	requestId?: string;
	user: UserSummary;
}

// Every change invalidates the "Friends" tag, so the list (and the request
// badge in the header) refetch automatically.
export const friendsApiSlice = apiSlice.injectEndpoints({
	endpoints: (builder) => ({
		getFriends: builder.query<FriendsResponse, void>({
			query: () => FRIENDS_URL,
			providesTags: ["Friends"]
		}),
		sendFriendRequest: builder.mutation<SendFriendRequestResponse, string>({
			query: (displayName) => ({
				url: `${FRIENDS_URL}/requests`,
				method: "POST",
				body: { displayName }
			}),
			invalidatesTags: ["Friends"]
		}),
		acceptFriendRequest: builder.mutation<{ status: string }, string>({
			query: (requestId) => ({
				url: `${FRIENDS_URL}/requests/${requestId}/accept`,
				method: "POST"
			}),
			invalidatesTags: ["Friends"]
		}),
		declineFriendRequest: builder.mutation<{ status: string }, string>({
			query: (requestId) => ({
				url: `${FRIENDS_URL}/requests/${requestId}/decline`,
				method: "POST"
			}),
			invalidatesTags: ["Friends"]
		}),
		cancelFriendRequest: builder.mutation<{ status: string }, string>({
			query: (requestId) => ({
				url: `${FRIENDS_URL}/requests/${requestId}`,
				method: "DELETE"
			}),
			invalidatesTags: ["Friends"]
		}),
		removeFriend: builder.mutation<{ status: string }, string>({
			query: (userId) => ({
				url: `${FRIENDS_URL}/${userId}`,
				method: "DELETE"
			}),
			invalidatesTags: ["Friends"]
		})
	})
});

export const {
	useGetFriendsQuery,
	useSendFriendRequestMutation,
	useAcceptFriendRequestMutation,
	useDeclineFriendRequestMutation,
	useCancelFriendRequestMutation,
	useRemoveFriendMutation
} = friendsApiSlice;
