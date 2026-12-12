// Socket.IO is used for server -> client delivery only. Clients send messages
// through the REST API, which saves them and then broadcasts the saved copy.

/** A saved message as broadcast to clients (the Message document's JSON). */
export interface MessagePayload {
	_id: string;
	user: string;
	text: string;
	sender?: string;
	recipient?: string;
	recipientGroup?: string;
	seen?: boolean;
	timestamp: string;
	createdAt?: string;
}

/**
 * Tells a user their friends list changed. `user` is the display name of the
 * other person, for notifications ("alice sent you a friend request").
 */
export interface FriendsEvent {
	type: "request-received" | "request-accepted" | "changed";
	user?: string;
}

/** Tells a user one of their groups changed, or that they were added or removed. */
export interface GroupsEvent {
	/** "removed" means someone else removed you; "left" is you leaving (from another tab). */
	type: "added" | "removed" | "left" | "updated";
	groupId: string;
	groupName?: string;
}

export interface ServerToClientEvents {
	"chat-message": (msg: MessagePayload) => void;
	"group-message": (msg: MessagePayload) => void;
	"friends-updated": (event: FriendsEvent) => void;
	"groups-updated": (event: GroupsEvent) => void;
}

// Clients emit nothing: there is no client -> server event to spoof or abuse.
export type ClientToServerEvents = Record<string, never>;

/** Identity attached to each socket by the authentication middleware. */
export interface SocketData {
	userId: string;
	displayName: string;
	groupIds: string[];
}
