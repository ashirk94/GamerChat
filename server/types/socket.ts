// Shapes of the payloads relayed over Socket.IO.
// Clients send text/recipient only; the server fills in the sender identity and timestamp.

export interface ChatMessagePayload {
	user?: string;
	text: string;
	sender?: string;
	recipient: string;
	seen?: boolean;
	timestamp?: string;
}

export interface GroupMessagePayload {
	text: string;
	sender?: string;
	group?: string;
	timestamp?: string;
}

export interface ServerToClientEvents {
	"chat-message": (msg: ChatMessagePayload) => void;
	"group-message": (msg: GroupMessagePayload) => void;
}

export interface ClientToServerEvents {
	"chat-message": (msg: ChatMessagePayload) => void;
	"group-message": (msg: GroupMessagePayload, groupId: string) => void;
	"join-group": (groupId: string) => void;
	"leave-group": (groupId: string) => void;
}

/** Identity attached to each socket by the authentication middleware. */
export interface SocketData {
	userId: string;
	displayName: string;
}
