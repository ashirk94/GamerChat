import type { Types } from "mongoose";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";

type Id = Types.ObjectId | string;

/** True if the two users are (accepted) friends. */
export async function areFriends(a: Id, b: Id): Promise<boolean> {
	return Boolean(await Friendship.exists({ pairKey: pairKeyFor(a, b), status: "accepted" }));
}

/** The subset of `others` who are friends with `userId`. */
export async function friendsAmong(userId: Id, others: Id[]): Promise<Set<string>> {
	if (others.length === 0) return new Set();
	const friendships = await Friendship.find(
		{ pairKey: { $in: others.map((other) => pairKeyFor(userId, other)) }, status: "accepted" },
		"requester recipient"
	);
	const me = userId.toString();
	return new Set(
		friendships.map((f) =>
			f.requester.toString() === me ? f.recipient.toString() : f.requester.toString()
		)
	);
}
