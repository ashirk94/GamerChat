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

export interface ServerToClientEvents {
	"chat-message": (msg: MessagePayload) => void;
	"group-message": (msg: MessagePayload) => void;
}

// Clients emit nothing: there is no client -> server event to spoof or abuse.
export type ClientToServerEvents = Record<string, never>;

/** Identity attached to each socket by the authentication middleware. */
export interface SocketData {
	userId: string;
	displayName: string;
	groupIds: string[];
}
