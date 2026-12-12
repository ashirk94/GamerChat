import { useEffect, useState, type ReactNode } from "react";
import { io } from "socket.io-client";
import { useAppSelector } from "../reduxStore";
import { SocketContext, type ChatSocket } from "../hooks/socketContext";

/**
 * One real-time connection for the whole app while a user is logged in, so
 * live messages and friend notifications work on every page.
 *
 * The socket only receives: messages are sent through the REST API, which saves
 * them and then broadcasts the saved copy (with its _id) to the right users.
 */
function SocketProvider({ children }: { children: ReactNode }) {
	const userId = useAppSelector((state) => state.auth.userInfo?._id);
	const [socket, setSocket] = useState<ChatSocket | null>(null);

	useEffect(() => {
		if (!userId) return;

		// Same-origin connection (Vite proxies /socket.io in development); the
		// server authenticates it with the httpOnly jwt cookie.
		const connection: ChatSocket = io();
		connection.on("connect_error", (error) => {
			console.error("Socket connection failed:", error.message);
		});
		setSocket(connection);

		return () => {
			connection.disconnect();
			setSocket(null);
		};
	}, [userId]);

	return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

export default SocketProvider;
