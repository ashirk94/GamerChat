import type { Types } from "mongoose";
import Friendship from "./models/FriendshipModel.js";
import { userRoom } from "./realtime.js";
import type { ChatServer } from "./socket.js";

// Who is online. A user is online while at least one of their tabs is connected.
// This lives in memory, so it assumes a single server process; running several
// would need a shared store such as Redis (and the Socket.IO Redis adapter).

const connections = new Map<string, number>();

export const isOnline = (userId: string) => (connections.get(userId) ?? 0) > 0;

/** Ids of everyone the user is (accepted) friends with. */
export async function friendIds(userId: string | Types.ObjectId): Promise<string[]> {
	const me = userId.toString();
	const friendships = await Friendship.find(
		{ status: "accepted", $or: [{ requester: me }, { recipient: me }] },
		"requester recipient"
	);
	return friendships.map((f) =>
		f.requester.toString() === me ? f.recipient.toString() : f.requester.toString()
	);
}

/** The user's friends who are online right now. */
export async function onlineFriends(userId: string): Promise<string[]> {
	return (await friendIds(userId)).filter(isOnline);
}

/** Records a new connection; returns true if this made the user come online. */
export function connected(userId: string): boolean {
	const count = (connections.get(userId) ?? 0) + 1;
	connections.set(userId, count);
	return count === 1;
}

/** Records a closed connection; returns true if this made the user go offline. */
export function disconnected(userId: string): boolean {
	const count = (connections.get(userId) ?? 0) - 1;
	if (count <= 0) {
		connections.delete(userId);
		return true;
	}
	connections.set(userId, count);
	return false;
}

/** Tells the user's friends that they came online or went offline. */
export async function announcePresence(io: ChatServer, userId: string, online: boolean): Promise<void> {
	const friends = await friendIds(userId);
	if (friends.length > 0) io.to(friends.map(userRoom)).emit("presence-updated", { userId, online });
}
