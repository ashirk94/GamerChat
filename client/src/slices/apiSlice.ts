import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import Cookies from "js-cookie";

const baseQuery = fetchBaseQuery({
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

export const apiSlice = createApi({
	baseQuery,
	tagTypes: ["Friends", "Groups"],
	endpoints: () => ({})
});
