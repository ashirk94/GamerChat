import { apiSlice } from "./apiSlice";
import type { ChatMessage, Group, GroupDetails } from "../types";

const GROUPS_URL = "/groups";

export interface CreateGroupRequest {
	name: string;
	userIds: string[];
}

export const groupApiSlice = apiSlice.injectEndpoints({
	endpoints: (builder) => ({
		createGroup: builder.mutation<Group, CreateGroupRequest>({
			query: (data) => ({
				url: GROUPS_URL,
				method: "POST",
				body: data
			}),
			invalidatesTags: ["Groups"]
		}),
		getGroups: builder.query<Group[], void>({
			query: () => ({
				url: GROUPS_URL,
				method: "GET"
			}),
			providesTags: ["Groups"]
		}),
		getGroupDetails: builder.query<GroupDetails, string>({
			query: (groupId) => `${GROUPS_URL}/${groupId}`,
			providesTags: ["Groups"]
		}),
		renameGroup: builder.mutation<GroupDetails, { groupId: string; name: string }>({
			query: ({ groupId, name }) => ({
				url: `${GROUPS_URL}/${groupId}`,
				method: "PATCH",
				body: { name }
			}),
			invalidatesTags: ["Groups"]
		}),
		addUserToGroup: builder.mutation<GroupDetails, { id: string; data: { userId: string } }>({
			query: ({ id, data }) => ({
				url: `${GROUPS_URL}/${id}/add-user`,
				method: "PUT",
				body: data
			}),
			invalidatesTags: ["Groups"]
		}),
		removeGroupMember: builder.mutation<GroupDetails, { groupId: string; userId: string }>({
			query: ({ groupId, userId }) => ({
				url: `${GROUPS_URL}/${groupId}/members/${userId}`,
				method: "DELETE"
			}),
			invalidatesTags: ["Groups"]
		}),
		leaveGroup: builder.mutation<{ status: string; deleted: boolean }, string>({
			query: (groupId) => ({
				url: `${GROUPS_URL}/${groupId}/leave`,
				method: "POST"
			}),
			invalidatesTags: ["Groups"]
		}),
		getGroupMessages: builder.query<ChatMessage[], string>({
			query: (groupId) => ({
				url: `${GROUPS_URL}/${groupId}/messages`,
				method: "GET"
			})
		}),
		deleteGroupHistory: builder.mutation<{ message: string }, string>({
			query: (groupId) => ({
				url: `${GROUPS_URL}/${groupId}/delete`,
				method: "POST"
			})
		}),
		sendMessageToGroup: builder.mutation<
			ChatMessage,
			{ groupId: string; data: { message: string; replyTo?: string } }
		>({
			query: ({ groupId, data }) => ({
				url: `${GROUPS_URL}/${groupId}/message`,
				method: "POST",
				body: data
			})
		})
	})
});

export const {
	useCreateGroupMutation,
	useGetGroupsQuery,
	useGetGroupDetailsQuery,
	useRenameGroupMutation,
	useAddUserToGroupMutation,
	useRemoveGroupMemberMutation,
	useLeaveGroupMutation,
	useGetGroupMessagesQuery,
	useDeleteGroupHistoryMutation,
	useSendMessageToGroupMutation
} = groupApiSlice;
