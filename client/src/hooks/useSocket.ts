import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type {
	ChatMessage,
	ClientToServerEvents,
	ServerToClientEvents,
	UserInfo
} from "../types";

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Subscribes to real-time messages for the logged-in user.
 *
 * The socket only receives: messages are sent through the REST API, which saves
 * them and then broadcasts the saved copy (with its _id) to the right users.
 *
 * Handlers are read through refs, so the socket always calls the latest ones
 * and never sees stale component state, without reconnecting on every render.
 */
export const useSocket = (
	userInfo: UserInfo | null,
	onMessage: (msg: ChatMessage) => void,
	onGroupMessage: (msg: ChatMessage) => void
): void => {
	const onMessageRef = useRef(onMessage);
	const onGroupMessageRef = useRef(onGroupMessage);
	onMessageRef.current = onMessage;
	onGroupMessageRef.current = onGroupMessage;

	const userId = userInfo?._id;

	useEffect(() => {
		if (!userId) return;

		// Same-origin connection (Vite proxies /socket.io in development); the
		// server authenticates it with the httpOnly jwt cookie.
		const socket: ChatSocket = io();

		socket.on("connect_error", (error) => {
			console.error("Socket connection failed:", error.message);
		});
		socket.on("chat-message", (msg) => onMessageRef.current(msg));
		socket.on("group-message", (msg) => onGroupMessageRef.current(msg));

		return () => {
			socket.disconnect();
		};
	}, [userId]);
};
