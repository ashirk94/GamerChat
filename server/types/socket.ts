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
	/** One entry per person per emoji. */
	reactions?: { emoji: string; user: string }[];
	/** The message this one replies to, with a snapshot of what it said. */
	replyTo?: string;
	replyPreview?: { sender: string; text: string };
}

/** Where someone is typing: a direct chat (identified by the other person's display name) or a group. */
export type TypingConversation =
	| { type: "direct"; displayName: string }
	| { type: "group"; groupId: string };

/** Sent to clients when a friend (or group member) starts or stops typing. */
export interface TypingEvent {
	userId: string;
	displayName: string;
	/** For direct chats, `displayName` is the typer; for groups, `groupId` says where. */
	groupId?: string;
	typing: boolean;
}

/** Sent to a user's friends when they connect or fully disconnect. */
export interface PresenceEvent {
	userId: string;
	online: boolean;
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
	/** The message's reactions changed. */
	"message-updated": (msg: MessagePayload) => void;
	"typing": (event: TypingEvent) => void;
	/** Which of your friends are online, sent on connect and when asked. */
	"presence-snapshot": (onlineUserIds: string[]) => void;
	"presence-updated": (event: PresenceEvent) => void;
}

// Messages are always sent through the REST API. The only things clients emit are
// ephemeral signals, and the server validates each one: "typing" is only relayed to
// real friends or fellow group members, and "presence-request" only reads your own friends.
// Payloads are `unknown` on purpose: they come from the network.
export interface ClientToServerEvents {
	typing: (payload: unknown) => void;
	"presence-request": () => void;
}

/** Identity attached to each socket by the authentication middleware. */
export interface SocketData {
	userId: string;
	displayName: string;
	groupIds: string[];
}
