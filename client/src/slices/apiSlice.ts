import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import Cookies from "js-cookie";
import { logout } from "./authSlice";

const rawBaseQuery = fetchBaseQuery({
	baseUrl: "/api",
	credentials: "include",
	prepareHeaders: (headers) => {
		// NOTE: the server sets the jwt cookie as httpOnly, so this is always undefined;
		// auth actually works via `credentials: "include"` sending the cookie.
		const token = Cookies.get("jwt");
		if (token) {
			headers.set("Authorization", `Bearer ${token}`);
		}
		return headers;
	}
});

// If the login cookie is gone or expired (e.g. the demo server restarted), the
// stored login is stale: sign out so the app redirects to the login page instead
// of retrying requests that can never succeed. Failed logins are left alone.
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
	const result = await rawBaseQuery(args, api, extra);
	const url = typeof args === "string" ? args : args.url;
	if (result.error?.status === 401 && !url.endsWith("/users/auth")) {
		api.dispatch(logout());
	}
	return result;
};

export const apiSlice = createApi({
	baseQuery,
	tagTypes: ["Friends", "Groups", "Forum", "Me"],
	endpoints: () => ({})
});
