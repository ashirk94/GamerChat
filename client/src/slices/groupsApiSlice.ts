import { apiSlice } from "./apiSlice";
import type { ChatMessage, Group } from "../types";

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
			})
		}),
		getGroups: builder.query<Group[], void>({
			query: () => ({
				url: GROUPS_URL,
				method: "GET"
			})
		}),
		addUserToGroup: builder.mutation<
			Group,
			{ id: string; data: { userId: string } }
		>({
			query: ({ id, data }) => ({
				url: `${GROUPS_URL}/${id}/add-user`,
				method: "PUT",
				body: data
			})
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
			{ groupId: string; data: { message: string } }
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
	useAddUserToGroupMutation,
	useGetGroupMessagesQuery,
	useDeleteGroupHistoryMutation,
	useSendMessageToGroupMutation
} = groupApiSlice;
