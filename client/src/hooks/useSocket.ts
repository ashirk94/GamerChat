import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
	ChatMessage,
	ClientToServerEvents,
	ServerToClientEvents,
	UserInfo
} from "../types";

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// NOTE: onMessage/onGroupMessage are captured once per userInfo change (see the
// dependency array), so they see stale state from the render that created the socket.
export const useSocket = (
	userInfo: UserInfo | null,
	selectedRecipient: string,
	onMessage: (msg: ChatMessage) => void,
	onGroupMessage: (msg: ChatMessage) => void
): ChatSocket | null => {
	const [socket, setSocket] = useState<ChatSocket | null>(null);

	useEffect(() => {
		// The server authenticates the handshake with the httpOnly jwt cookie,
		// so cookies must be sent with this cross-origin connection.
		const newSocket: ChatSocket = io("http://localhost:4000", {
			withCredentials: true
		});
		setSocket(newSocket);

		newSocket.on("connect_error", (error) => {
			console.error("Socket connection failed:", error.message);
		});

		newSocket.on("chat-message", onMessage);
		newSocket.on("group-message", onGroupMessage);

		return () => {
			newSocket.disconnect();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [userInfo]);

	return socket;
};
