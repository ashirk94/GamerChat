import { apiSlice } from "./apiSlice";
import type { PublicProfile, UserInfo, UserProfile, UserSummary } from "../types";

const USERS_URL = "/users";

export interface LoginRequest {
	email: string;
	password: string;
}

export interface RegisterRequest {
	displayName: string;
	email: string;
	password: string;
}

export const userApiSlice = apiSlice.injectEndpoints({
	endpoints: (builder) => ({
		login: builder.mutation<UserInfo, LoginRequest>({
			query: (data) => ({
				url: `${USERS_URL}/auth`,
				method: "POST",
				body: data
			})
		}),
		logout: builder.mutation<{ message: string }, void>({
			query: () => ({
				url: `${USERS_URL}/logout`,
				method: "POST"
			})
		}),
		register: builder.mutation<UserInfo, RegisterRequest>({
			query: (data) => ({
				url: `${USERS_URL}`,
				method: "POST",
				body: data
			})
		}),
		updateUser: builder.mutation<UserInfo, FormData>({
			query: (data) => ({
				url: `${USERS_URL}/profile`,
				method: "PUT",
				body: data
			})
		}),
		forgotPassword: builder.mutation<{ message: string }, string>({
			query: (email) => ({
				url: `${USERS_URL}/forgot-password`,
				method: "POST",
				body: { email }
			})
		}),
		resetPassword: builder.mutation<{ message: string }, { token: string; password: string }>({
			query: (data) => ({
				url: `${USERS_URL}/reset-password`,
				method: "POST",
				body: data
			})
		}),
		// Relationship changes (friend actions) invalidate "Friends", so profiles refresh too
		getPublicProfile: builder.query<PublicProfile, string>({
			query: (displayName) => `${USERS_URL}/user/${encodeURIComponent(displayName)}`,
			providesTags: ["Friends"]
		}),
		getAllUsers: builder.query<UserSummary[], void>({
			query: () => USERS_URL
		}),
		getUserProfile: builder.query<UserProfile, void>({
			query: () => ({
				url: `${USERS_URL}/profile`,
				method: "GET"
			})
		})
	})
});

export const {
	useLoginMutation,
	useLogoutMutation,
	useRegisterMutation,
	useUpdateUserMutation,
	useGetUserProfileQuery,
	useGetAllUsersQuery,
	useForgotPasswordMutation,
	useResetPasswordMutation,
	useGetPublicProfileQuery
} = userApiSlice;
