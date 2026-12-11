// Shapes of the data exchanged with the API and the socket server.

export interface ProfilePicture {
	data: string; // base64
	contentType?: string;
}

/** The logged-in user, as returned by login/register/profile update and stored in Redux. */
export interface UserInfo {
	_id: string;
	email: string;
	displayName: string;
	profilePicture?: ProfilePicture | null;
	fullName?: string;
	location?: string;
	bio?: string;
	phone?: string;
	visibility?: string;
	token?: string;
}

/** GET /api/users/profile */
export interface UserProfile {
	_id: string;
	email: string;
	displayName: string;
	visibility?: string;
	fullName?: string;
	bio?: string;
	location?: string;
	phone?: string;
	profilePicture: ProfilePicture | null;
}

/** A raw user document (GET /api/users, GET /api/users/user/:displayName). */
export interface UserSummary {
	_id: string;
	displayName: string;
	email?: string;
	profilePicture?: {
		contentType?: string;
		data?: { type: "Buffer"; data: number[] };
	};
}

/** Header info for the selected chat. */
export interface RecipientInfo {
	displayName: string;
	profilePicture?: string; // data: URL
}

export interface ChatMessage {
	_id?: string;
	user?: string;
	text: string;
	sender: string;
	recipient?: string;
	recipientGroup?: string;
	group?: string;
	seen?: boolean;
	timestamp: string;
}

export interface Group {
	_id: string;
	name: string;
	users: string[];
	createdBy?: string;
	messages?: string[];
}

export type ChatType = "" | "direct" | "group";

export interface ServerToClientEvents {
	"chat-message": (msg: ChatMessage) => void;
	"group-message": (msg: ChatMessage) => void;
}

export interface ClientToServerEvents {
	register: (displayName: string) => void;
	"chat-message": (msg: ChatMessage) => void;
	"group-message": (msg: ChatMessage, groupName: string) => void;
	"join-group": (groupName: string) => void;
	"leave-group": (groupName: string) => void;
}
