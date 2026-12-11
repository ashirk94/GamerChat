// Shapes of the payloads relayed over Socket.IO.
// NOTE: these are client-constructed objects; the server does not validate them.

export interface ChatMessagePayload {
	_id?: string;
	user?: string;
	text: string;
	sender: string;
	recipient: string;
	seen?: boolean;
	timestamp: string;
}

export interface GroupMessagePayload {
	text: string;
	sender: string;
	group: string;
	timestamp: string;
}

export interface ServerToClientEvents {
	"chat-message": (msg: ChatMessagePayload) => void;
	"group-message": (msg: GroupMessagePayload) => void;
}

export interface ClientToServerEvents {
	register: (displayName: string) => void;
	"chat-message": (msg: ChatMessagePayload) => void;
	"group-message": (msg: GroupMessagePayload, groupName: string) => void;
	"join-group": (groupName: string) => void;
	"leave-group": (groupName: string) => void;
}
