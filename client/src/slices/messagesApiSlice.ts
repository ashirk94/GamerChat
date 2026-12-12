import { apiSlice } from "./apiSlice";
import type { ChatMessage } from "../types";

const MESSAGES_URL = "/messages";

// The server derives the sender from the auth cookie, so requests only name the other party.
export interface ConversationRequest {
	recipient: string;
}

export interface SendMessageRequest {
	text: string;
	recipient: string;
}

export const messageApiSlice = apiSlice.injectEndpoints({
	endpoints: (builder) => ({
		getMessages: builder.query<ChatMessage[], string>({
			query: (displayName) => ({
				url: `${MESSAGES_URL}/${displayName}`,
				method: "GET"
			})
		}),
		sendMessage: builder.mutation<ChatMessage, SendMessageRequest>({
			query: (data) => ({
				url: MESSAGES_URL,
				method: "POST",
				body: data
			})
		}),
		markMessagesSeen: builder.mutation<{ message: string }, ConversationRequest>({
			query: (data) => ({
				url: `${MESSAGES_URL}/seen`,
				method: "POST",
				body: data
			})
		}),
		deleteMessages: builder.mutation<{ message: string }, ConversationRequest>({
			query: (data) => ({
				url: `${MESSAGES_URL}/delete`,
				method: "POST",
				body: data
			})
		})
	})
});

export const {
	useGetMessagesQuery,
	useSendMessageMutation,
	useMarkMessagesSeenMutation,
	useDeleteMessagesMutation
} = messageApiSlice;
