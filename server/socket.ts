import type { Server as HttpServer } from "node:http";
import mongoose from "mongoose";
import { Server as SocketIoServer } from "socket.io";
import Group from "./models/GroupModel.js";
import User, { findUserByDisplayName } from "./models/UserModel.js";
import { getUserFromToken } from "./middleware/authMiddleware.js";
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

// Rooms are namespaced so a client can never join another user's private room
// (or a raw socket-id room) via "join-group". User rooms are keyed by the
// immutable user id, so renaming can't leave a socket listening on a name
// that someone else later takes.
const userRoom = (userId: string) => `user:${userId}`;
const groupRoom = (groupId: string) => `group:${groupId}`;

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
		cors: {
			origin: allowedOrigins,
			methods: ["GET", "POST"],
			credentials: true // the browser must send the jwt cookie with the handshake
		}
	});

	// Authenticate every connection with the same JWT cookie the REST API uses
	io.use(async (socket, next) => {
		try {
			const token = parseCookies(socket.handshake.headers.cookie).jwt;
			const user = token ? await getUserFromToken(token) : null;
			if (!user) {
				next(new Error("Not authorized"));
				return;
			}
			socket.data.userId = user._id.toString();
			socket.data.displayName = user.displayName;
			next();
		} catch {
			next(new Error("Not authorized"));
		}
	});

	// Display names can change, so resolve the sender's current name per message
	async function currentDisplayName(userId: string): Promise<string | null> {
		const user = await User.findById(userId, "displayName");
		return user ? user.displayName : null;
	}

	io.on("connection", (socket) => {
		const { userId } = socket.data;

		// Each user receives direct messages in their own room (works across tabs)
		socket.join(userRoom(userId));

		socket.on("chat-message", async (msg) => {
			if (
				!msg ||
				typeof msg.text !== "string" ||
				typeof msg.recipient !== "string" ||
				msg.text.trim() === ""
			) {
				return;
			}

			try {
				const [sender, recipient] = await Promise.all([
					currentDisplayName(userId),
					findUserByDisplayName(msg.recipient, "displayName")
				]);
				if (!sender || !recipient) return;

				// Sender identity comes from the authenticated socket, never the payload
				io.to(userRoom(recipient._id.toString()))
					.to(userRoom(userId))
					.emit("chat-message", {
						user: userId,
						sender,
						recipient: recipient.displayName,
						text: msg.text,
						seen: false,
						timestamp: new Date().toISOString()
					});
			} catch (error) {
				console.error("Error relaying chat message:", error);
			}
		});

		socket.on("join-group", async (groupId) => {
			try {
				if (typeof groupId !== "string" || !mongoose.isValidObjectId(groupId)) {
					return;
				}
				const isMember = await Group.exists({ _id: groupId, users: userId });
				if (isMember) {
					await socket.join(groupRoom(groupId));
				}
			} catch (error) {
				console.error("Error joining group room:", error);
			}
		});

		socket.on("leave-group", (groupId) => {
			if (typeof groupId === "string") {
				socket.leave(groupRoom(groupId));
			}
		});

		socket.on("group-message", async (msg, groupId) => {
			if (
				typeof groupId !== "string" ||
				!msg ||
				typeof msg.text !== "string" ||
				msg.text.trim() === ""
			) {
				return;
			}

			// Only sockets that passed the membership check in "join-group" may post
			const room = groupRoom(groupId);
			if (!socket.rooms.has(room)) return;

			try {
				const sender = await currentDisplayName(userId);
				if (!sender) return;
				io.to(room).emit("group-message", {
					text: msg.text,
					sender,
					group: groupId,
					timestamp: new Date().toISOString()
				});
			} catch (error) {
				console.error("Error relaying group message:", error);
			}
		});
	});

	return io;
}
