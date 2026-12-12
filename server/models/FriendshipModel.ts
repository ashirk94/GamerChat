import mongoose, { Schema, type HydratedDocument, type Types } from "mongoose";

// One document per pair of users: a pending request from `requester` to
// `recipient`, or (once accepted) a friendship. Declining, cancelling, and
// unfriending delete the document.
export type FriendshipStatus = "pending" | "accepted";

export interface IFriendship {
	requester: Types.ObjectId;
	recipient: Types.ObjectId;
	status: FriendshipStatus;
	/** Both user ids, sorted: makes a pair unique regardless of who asked first. */
	pairKey: string;
	acceptedAt?: Date;
	createdAt?: Date;
	updatedAt?: Date;
}

export type FriendshipDocument = HydratedDocument<IFriendship>;

export function pairKeyFor(a: Types.ObjectId | string, b: Types.ObjectId | string): string {
	return [a.toString(), b.toString()].sort().join(":");
}

const FriendshipSchema = new Schema<IFriendship>(
	{
		requester: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
		recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
		status: { type: String, enum: ["pending", "accepted"], default: "pending", required: true },
		pairKey: { type: String, required: true, unique: true },
		acceptedAt: Date
	},
	{ timestamps: true }
);

const Friendship = mongoose.model<IFriendship>("Friendship", FriendshipSchema);

export default Friendship;
