import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { UserInfo, UserProfile } from "../types";

// authentication functions for the frontend

export interface AuthState {
	userInfo: UserInfo | null;
	token: string | null;
	profile: UserProfile | null;
}

const storedUserInfo = localStorage.getItem("userInfo");

const initialState: AuthState = {
	userInfo: storedUserInfo ? (JSON.parse(storedUserInfo) as UserInfo) : null,
	token: localStorage.getItem("token"),
	profile: null
};

const authSlice = createSlice({
	name: "auth",
	initialState,
	reducers: {
		setCredentials: (state, action: PayloadAction<UserInfo>) => {
			state.userInfo = action.payload;
			localStorage.setItem("userInfo", JSON.stringify(action.payload));
			// The API never returns a token (auth uses an httpOnly cookie), so only store one if present
			if (action.payload.token) {
				localStorage.setItem("token", action.payload.token);
			}
		},
		logout: (state) => {
			state.userInfo = null;
			state.token = null;
			state.profile = null;
			localStorage.removeItem("userInfo");
			localStorage.removeItem("token");
		},
		setProfile: (state, action: PayloadAction<UserProfile>) => {
			state.profile = action.payload;
		},
		clearProfile: (state) => {
			state.profile = null;
		}
	}
});

export const { setCredentials, logout, setProfile, clearProfile } =
	authSlice.actions;

export default authSlice.reducer;
