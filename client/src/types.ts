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
	username?: string;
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
	username?: string;
	/** Shareable code others can use to send you a friend request. */
	friendCode?: string;
	visibility?: string;
	fullName?: string;
	bio?: string;
	location?: string;
	phone?: string;
	skillLevel?: string;
	genres?: string[];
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
	/** One entry per person per emoji (user is a user id). */
	reactions?: { emoji: string; user: string }[];
	replyTo?: string;
	replyPreview?: { sender: string; text: string };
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
	username?: string;
	memberSince?: string;
	visibility: string;
	relationship: Relationship;
	/** The pending request between you, if any (to accept or cancel it). */
	requestId?: string;
	/** Null when their visibility setting hides these from you. */
	details: { fullName: string; bio: string; location: string } | null;
	/** Skill level and the kinds of games they play; null for private profiles. */
	gamerTags?: { skillLevel: string | null; genres: string[] } | null;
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

/** Pushed when a friend or group member starts or stops typing. */
export interface TypingEvent {
	userId: string;
	displayName: string;
	groupId?: string;
	typing: boolean;
}

export type TypingConversation =
	| { type: "direct"; displayName: string }
	| { type: "group"; groupId: string };

export interface PresenceEvent {
	userId: string;
	online: boolean;
}

export interface ServerToClientEvents {
	"chat-message": (msg: ChatMessage) => void;
	"group-message": (msg: ChatMessage) => void;
	"friends-updated": (event: FriendsEvent) => void;
	"groups-updated": (event: GroupsEvent) => void;
	"message-updated": (msg: ChatMessage) => void;
	typing: (event: TypingEvent) => void;
	"presence-snapshot": (onlineUserIds: string[]) => void;
	"presence-updated": (event: PresenceEvent) => void;
}

// Messages are sent through the REST API; the socket only carries these signals
export interface ClientToServerEvents {
	typing: (payload: { conversation: TypingConversation; typing: boolean }) => void;
	"presence-request": () => void;
}

// --- Forum -------------------------------------------------------------------

export type ForumCategory = "looking-for-group" | "game-talk" | "general";

export interface ForumPostSummary {
	_id: string;
	author: UserSummary;
	title: string;
	/** Only included when reading a single post. */
	body?: string;
	category: ForumCategory;
	game: string;
	genres: string[];
	skillLevel: string; // a skill level, or "Any"
	replyCount: number;
	lastActivityAt: string;
	createdAt?: string;
}

export interface ForumPostsResponse {
	posts: ForumPostSummary[];
	total: number;
	page: number;
	pages: number;
}

export interface ForumReply {
	_id: string;
	author: UserSummary;
	body: string;
	createdAt: string;
}

export interface ForumThread {
	post: ForumPostSummary;
	replies: ForumReply[];
}

export interface ForumPostFilters {
	category?: ForumCategory | "";
	genre?: string;
	skill?: string;
	q?: string;
	page?: number;
}

export interface NewForumPost {
	title: string;
	body: string;
	category: ForumCategory;
	game?: string;
	genres: string[];
	skillLevel: string;
}

/** A player listed in the forum's player directory. */
export interface ForumPlayer extends UserSummary {
	skillLevel: string | null;
	genres: string[];
}

export interface PlayerFilters {
	skill?: string;
	genre?: string;
	q?: string;
}

/** A match from the "add a friend" search (GET /api/users/search). */
export interface UserSearchResult extends UserSummary {
	username: string | null;
}
