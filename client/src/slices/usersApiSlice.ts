import { apiSlice } from "./apiSlice";
import type { UserInfo, UserProfile, UserSummary } from "../types";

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
	useGetAllUsersQuery
} = userApiSlice;
