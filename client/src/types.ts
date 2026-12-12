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

/** Public view of a user (GET /api/users, GET /api/users/user/:displayName). */
export interface UserSummary {
	_id: string;
	displayName: string;
	profilePicture?: ProfilePicture | null;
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

/** A friend, as listed on the friends page (public fields only). */
export interface Friend extends UserSummary {
	friendsSince?: string;
}

export interface FriendRequest {
	requestId: string;
	user: UserSummary;
	sentAt?: string;
}

/** GET /api/friends */
export interface FriendsResponse {
	friends: Friend[];
	incoming: FriendRequest[];
	outgoing: FriendRequest[];
}

/** Pushed when the user's friends or requests change; `user` is the other person. */
export interface FriendsEvent {
	type: "request-received" | "request-accepted" | "changed";
	user?: string;
}

export type Relationship = "self" | "friends" | "incoming" | "outgoing" | "none";

/** GET /api/users/user/:displayName: another user's profile, as you may see it. */
export interface PublicProfile extends UserSummary {
	memberSince?: string;
	visibility: string;
	relationship: Relationship;
	/** The pending request between you, if any (to accept or cancel it). */
	requestId?: string;
	/** Null when their visibility setting hides these from you. */
	details: { fullName: string; bio: string; location: string } | null;
}

/** GET /api/groups/:id */
export interface GroupDetails {
	_id: string;
	name: string;
	ownerId: string | null;
	members: UserSummary[];
}

/** Pushed when one of the user's groups changes, or they're added or removed. */
export interface GroupsEvent {
	type: "added" | "removed" | "left" | "updated";
	groupId: string;
	groupName?: string;
}

export interface ServerToClientEvents {
	"chat-message": (msg: ChatMessage) => void;
	"group-message": (msg: ChatMessage) => void;
	"friends-updated": (event: FriendsEvent) => void;
	"groups-updated": (event: GroupsEvent) => void;
}

// The socket is receive-only; messages are sent through the REST API
export type ClientToServerEvents = Record<string, never>;
