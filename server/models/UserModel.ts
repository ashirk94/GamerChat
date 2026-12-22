import mongoose, {
	Schema,
	type HydratedDocument,
	type Model,
	type Types
} from "mongoose";
import bcrypt from "bcryptjs";
import { GENRES, SKILL_LEVELS } from "../utils/gamerTags.js";
import { generateFriendCode, usernameFromDisplayName } from "../utils/handles.js";

export interface IUser {
	email: string;
	password: string;
	displayName: string;
	profilePicture?: {
		data?: Buffer;
		contentType?: string;
	};
	socketId?: string;
	hasUnreadMessage?: boolean;
	isOnline?: boolean;
	admin?: boolean;
	fullName?: string;
	phone?: string;
	bio?: string;
	location?: string;
	visibility: string;
	/** Unique lowercase handle, e.g. "karim". */
	username?: string;
	/** Shareable code (e.g. AB3D-7KQ2) others can use to send a friend request. */
	friendCode?: string;
	/** Self-described skill level, used to group players in the forum. */
	skillLevel?: string;
	/** Kinds of games the user plays, used to group players in the forum. */
	genres: string[];
	groups: Types.ObjectId[];
	/** SHA-256 of the current password reset token (the token itself is only emailed). */
	passwordResetTokenHash?: string;
	passwordResetExpires?: Date;
	/** Login tokens issued before this time are rejected (set on password reset). */
	passwordChangedAt?: Date;
	createdAt?: Date;
}

export interface IUserMethods {
	matchPassword(enteredPassword: string): Promise<boolean>;
}

export type UserModelType = Model<IUser, object, IUserMethods>;
export type UserDocument = HydratedDocument<IUser, IUserMethods>;

// User model
const UserSchema = new Schema<IUser, UserModelType, IUserMethods>(
	{
		email: { type: String, required: true, unique: true },
		// Never returned by queries unless explicitly requested with .select("+password")
		password: { type: String, required: true, select: false },
		displayName: { type: String, required: true },
		profilePicture: {
			data: Buffer,
			contentType: String
		},
		socketId: String,
		hasUnreadMessage: Boolean,
		isOnline: Boolean,
		admin: Boolean,
		fullName: String,
		phone: String,
		bio: String,
		location: String,
		visibility: {
			type: String,
			default: "Public"
		},
		username: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
		friendCode: { type: String, unique: true, sparse: true, uppercase: true },
		skillLevel: { type: String, enum: SKILL_LEVELS },
		genres: { type: [{ type: String, enum: GENRES }], default: [] },
		groups: [
			{
				type: Schema.Types.ObjectId,
				ref: "Group"
			}
		],
		passwordResetTokenHash: { type: String, select: false, index: true, sparse: true },
		passwordResetExpires: { type: Date, select: false },
		passwordChangedAt: Date
	},
	{ timestamps: true }
);

// Display names identify users in messages, so they must be unique (case-insensitively)
export const DISPLAY_NAME_COLLATION = { locale: "en", strength: 2 };
UserSchema.index(
	{ displayName: 1 },
	{ unique: true, collation: DISPLAY_NAME_COLLATION }
);

// Every user gets a friend code, and a username derived from their display name
// if they didn't choose one
UserSchema.pre("validate", async function (next) {
	try {
		if (!this.friendCode) this.friendCode = generateFriendCode();
		if (!this.username && this.displayName) {
			const base = usernameFromDisplayName(this.displayName);
			let candidate = base;
			for (let n = 2; await User.exists({ username: candidate, _id: { $ne: this._id } }); n++) {
				candidate = `${base.slice(0, 20 - String(n).length)}${n}`;
			}
			this.username = candidate;
		}
		next();
	} catch (error) {
		next(error as Error);
	}
});

// Hashes the password before saving it to the database
UserSchema.pre("save", async function (next) {
	if (!this.isModified("password")) {
		return next();
	}

	try {
		const salt = await bcrypt.genSalt(10);
		this.password = await bcrypt.hash(this.password, salt);
		next();
	} catch (error) {
		return next(error as Error);
	}
});

UserSchema.method(
	"matchPassword",
	async function (this: UserDocument, enteredPassword: string) {
		return bcrypt.compare(enteredPassword, this.password);
	}
);

// Creates user model
const User = mongoose.model<IUser, UserModelType>("User", UserSchema);

/** Lookup by username (stored lowercase). */
export function findUserByUsername(username: string, projection?: string) {
	return User.findOne({ username }, projection);
}

/** Case-insensitive lookup by display name (uses the unique index's collation). */
export function findUserByDisplayName(displayName: string, projection?: string) {
	return User.findOne({ displayName }, projection).collation(
		DISPLAY_NAME_COLLATION
	);
}

export default User;
