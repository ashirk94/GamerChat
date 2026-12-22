import type { Server as HttpServer } from "node:http";
import { Server as SocketIoServer } from "socket.io";
import Group from "./models/GroupModel.js";
import { getUserFromToken } from "./middleware/authMiddleware.js";
import { groupRoom, userRoom } from "./realtime.js";
import { announcePresence, connected, disconnected, onlineFriends } from "./presence.js";
import { findUserByDisplayName } from "./models/UserModel.js";
import { areFriends } from "./utils/friends.js";
import type {
	ClientToServerEvents,
	ServerToClientEvents,
	SocketData
} from "./types/socket.js";

export type ChatServer = SocketIoServer<
	ClientToServerEvents,
	ServerToClientEvents,
	Record<string, never>,
	SocketData
>;

/** Parses a Cookie header into a name -> value map. */
export function parseCookies(header: string | undefined): Record<string, string> {
	const cookies: Record<string, string> = {};
	if (!header) return cookies;
	for (const part of header.split(";")) {
		const index = part.indexOf("=");
		if (index === -1) continue;
		const name = part.slice(0, index).trim();
		const value = part.slice(index + 1).trim();
		try {
			cookies[name] = decodeURIComponent(value);
		} catch {
			cookies[name] = value;
		}
	}
	return cookies;
}

export function attachSocketServer(
	httpServer: HttpServer,
	allowedOrigins: string[]
): ChatServer {
	const io: ChatServer = new SocketIoServer(httpServer, {
		// The client connects same-origin (Vite proxies /socket.io in development),
		// so CORS only matters if the client is served from a different origin.
		cors: {
			origin: allowedOrigins,
			methods: ["GET", "POST"],
			credentials: true
		}
	});

	// Authenticate every connection with the same JWT cookie the REST API uses,
	// and look up the user's groups before the connection is accepted.
	io.use(async (socket, next) => {
		try {
			const token = parseCookies(socket.handshake.headers.cookie).jwt;
			const user = token ? await getUserFromToken(token) : null;
			if (!user) {
				next(new Error("Not authorized"));
				return;
			}
			const groups = await Group.find({ users: user._id }, "_id");
			socket.data.userId = user._id.toString();
			socket.data.displayName = user.displayName;
			socket.data.groupIds = groups.map((group) => group._id.toString());
			next();
		} catch {
			next(new Error("Not authorized"));
		}
	});

	io.on("connection", (socket) => {
		const { userId, groupIds } = socket.data;

		// Private room for direct messages (one per user, shared by all their tabs),
		// plus a room per group the user belongs to. Rooms for groups created or
		// joined later are added by the REST controllers (see realtime.ts).
		socket.join([userRoom(userId), ...groupIds.map(groupRoom)]);

		// Presence: tell friends when this user's first tab connects (and last one
		// closes), and tell this socket which friends are already online
		if (connected(userId)) void announcePresence(io, userId, true).catch(() => {});
		const sendSnapshot = () =>
			onlineFriends(userId)
				.then((ids) => socket.emit("presence-snapshot", ids))
				.catch(() => {});
		void sendSnapshot();
		socket.on("presence-request", () => void sendSnapshot());

		// Typing indicators are ephemeral and untrusted: validate the shape, relay
		// only to real friends or fellow group members, and drop bursts
		let lastTyping = 0;
		socket.on("typing", async (payload) => {
			const now = Date.now();
			if (now - lastTyping < 300) return;
			lastTyping = now;
			try {
				const input = payload as { conversation?: unknown; typing?: unknown } | null;
				const conversation = input?.conversation as { type?: unknown; displayName?: unknown; groupId?: unknown } | undefined;
				if (typeof input?.typing !== "boolean" || !conversation) return;
				const event = { userId, displayName: socket.data.displayName, typing: input.typing };

				if (conversation.type === "group" && typeof conversation.groupId === "string") {
					// Group membership was read when the socket connected and is kept current by joinGroupRoom/leaveGroupRoom
					if (!socket.rooms.has(groupRoom(conversation.groupId))) return;
					socket.to(groupRoom(conversation.groupId)).emit("typing", { ...event, groupId: conversation.groupId });
				} else if (conversation.type === "direct" && typeof conversation.displayName === "string") {
					const other = await findUserByDisplayName(conversation.displayName, "_id");
					if (!other || !(await areFriends(userId, other._id))) return;
					io.to(userRoom(other._id)).emit("typing", event);
				}
			} catch {
				// A bad signal is simply ignored
			}
		});

		socket.on("disconnect", () => {
			if (disconnected(userId)) void announcePresence(io, userId, false).catch(() => {});
		});
	});

	return io;
}
