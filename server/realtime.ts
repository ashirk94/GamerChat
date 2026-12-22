import type { Types } from "mongoose";
import type { MessageDocument } from "./models/MessageModel.js";
import type { ChatServer } from "./socket.js";
import type { FriendsEvent, GroupsEvent, MessagePayload } from "./types/socket.js";

// Real-time fan-out used by the REST controllers. Messages are only broadcast
// after they have been saved, so every live message carries its database _id
// and nothing is shown to anyone that wasn't persisted.

type Id = string | Types.ObjectId;

// Rooms are namespaced, and user rooms are keyed by the immutable user id
export const userRoom = (userId: Id) => `user:${userId.toString()}`;
export const groupRoom = (groupId: Id) => `group:${groupId.toString()}`;

let io: ChatServer | null = null;

/** Registers the Socket.IO server. Until this is called (e.g. in unit tests), broadcasts are no-ops. */
export function setChatServer(server: ChatServer | null): void {
	io = server;
}

function toPayload(message: MessageDocument): MessagePayload {
	return message.toJSON({ flattenObjectIds: true }) as unknown as MessagePayload;
}

/** Delivers a saved direct message to the recipient and to the sender's other tabs. */
export function emitDirectMessage(
	message: MessageDocument,
	senderId: Id,
	recipientId: Id
): void {
	if (!io) return;
	io.to([userRoom(recipientId), userRoom(senderId)]).emit(
		"chat-message",
		toPayload(message)
	);
}

/** Delivers a saved group message to every connected member. */
export function emitGroupMessage(message: MessageDocument, groupId: Id): void {
	if (!io) return;
	io.to(groupRoom(groupId)).emit("group-message", toPayload(message));
}

/** Tells everyone in a conversation that a message changed (its reactions). */
export function emitMessageUpdate(message: MessageDocument, rooms: string[]): void {
	if (!io || rooms.length === 0) return;
	io.to(rooms).emit("message-updated", toPayload(message));
}

/** Tells a user (in every open tab) that their friends or friend requests changed. */
export function emitFriendsUpdate(userId: Id, event: FriendsEvent): void {
	if (!io) return;
	io.to(userRoom(userId)).emit("friends-updated", event);
}

/** Tells a user (in every open tab) that one of their groups changed. */
export function emitGroupsUpdate(userId: Id, event: GroupsEvent): void {
	if (!io) return;
	io.to(userRoom(userId)).emit("groups-updated", event);
}

/** Removes these users' connected sockets from a group's room (left or removed). */
export function leaveGroupRoom(userIds: Id[], groupId: Id): void {
	if (!io || userIds.length === 0) return;
	io.in(userIds.map(userRoom)).socketsLeave(groupRoom(groupId));
}

/** Adds the connected sockets of these users to a group's room (new group or new member). */
export function joinGroupRoom(userIds: Id[], groupId: Id): void {
	if (!io || userIds.length === 0) return;
	io.in(userIds.map(userRoom)).socketsJoin(groupRoom(groupId));
}
