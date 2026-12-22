import asyncHandler from "express-async-handler";
import mongoose, { type Types } from "mongoose";
import type { Request, Response } from "express";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";
import User, { findUserByDisplayName, findUserByUsername, type IUser } from "../models/UserModel.js";
import { isValidUsername, normalizeUsername, parseFriendCode } from "../utils/handles.js";
import { emitFriendsUpdate } from "../realtime.js";
import { isDuplicateKeyError, requireString } from "../utils/validation.js";
import { publicUser } from "../utils/publicUser.js";

// All routes here run behind `protect`; the caller is always req.user.
// Users are referenced by id, so renaming never affects friendships.

type PublicFields = Pick<IUser, "displayName" | "profilePicture"> & { _id: Types.ObjectId };
const PUBLIC_FIELDS = "displayName profilePicture";

function requireObjectId(res: Response, value: unknown, field: string): string {
	if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
		res.status(400);
		throw new Error(`${field} must be a valid id`);
	}
	return value;
}

function notFound(res: Response, message: string): never {
	res.status(404);
	throw new Error(message);
}

// GET /api/friends: friends plus incoming and outgoing requests
const getFriends = asyncHandler(async (req, res) => {
	const me = req.user!._id;
	const docs = await Friendship.find({ $or: [{ requester: me }, { recipient: me }] })
		.populate<{ requester: PublicFields | null; recipient: PublicFields | null }>(
			"requester recipient",
			PUBLIC_FIELDS
		)
		.sort({ updatedAt: -1 });

	const friends = [];
	const incoming = [];
	const outgoing = [];

	for (const doc of docs) {
		const { requester, recipient } = doc;
		if (!requester || !recipient) continue; // the other account no longer exists

		const iAmRequester = requester._id.equals(me);
		const other = iAmRequester ? recipient : requester;

		if (doc.status === "accepted") {
			friends.push({ ...publicUser(other), friendsSince: doc.acceptedAt });
		} else if (iAmRequester) {
			outgoing.push({ requestId: doc._id.toString(), user: publicUser(other), sentAt: doc.createdAt });
		} else {
			incoming.push({ requestId: doc._id.toString(), user: publicUser(other), sentAt: doc.createdAt });
		}
	}

	friends.sort((a, b) => a.displayName.localeCompare(b.displayName));
	res.json({ friends, incoming, outgoing });
});

/**
 * Finds who a friend request is for. Accepts a friend code (AB3D-7KQ2), a
 * username (with or without "@"), or a display name, tried in that order.
 */
async function findRequestTarget(identifier: string) {
	const text = identifier.trim();
	const code = parseFriendCode(text);
	if (code) {
		const byCode = await User.findOne({ friendCode: code }, "displayName");
		if (byCode) return byCode;
	}
	const username = normalizeUsername(text);
	if (isValidUsername(username)) {
		const byUsername = await findUserByUsername(username, "displayName");
		if (byUsername) return byUsername;
	}
	return findUserByDisplayName(text, "displayName");
}

// POST /api/friends/requests { identifier } (a friend code, username, or display name)
const sendFriendRequest = asyncHandler(
	async (req: Request<object, unknown, { identifier?: unknown; displayName?: unknown }>, res) => {
		const me = req.user!;
		const name = requireString(res, req.body.identifier ?? req.body.displayName, "identifier");

		const target = await findRequestTarget(name);
		if (!target) notFound(res, "User not found");
		if (target._id.equals(me._id)) {
			res.status(400);
			throw new Error("You can't send a friend request to yourself");
		}

		const pairKey = pairKeyFor(me._id, target._id);
		const existing = await Friendship.findOne({ pairKey });

		if (existing?.status === "accepted") {
			res.status(400);
			throw new Error(`You're already friends with ${target.displayName}`);
		}
		if (existing && existing.requester.equals(me._id)) {
			res.status(400);
			throw new Error(`You already sent ${target.displayName} a friend request`);
		}
		if (existing) {
			// They already asked us: asking back means yes
			existing.status = "accepted";
			existing.acceptedAt = new Date();
			await existing.save();
			emitFriendsUpdate(target._id, { type: "request-accepted", user: me.displayName });
			emitFriendsUpdate(me._id, { type: "changed" });
			res.status(200).json({ status: "accepted", user: publicUser(target) });
			return;
		}

		try {
			const request = await Friendship.create({
				requester: me._id,
				recipient: target._id,
				pairKey
			});
			emitFriendsUpdate(target._id, { type: "request-received", user: me.displayName });
			emitFriendsUpdate(me._id, { type: "changed" });
			res.status(201).json({
				status: "pending",
				requestId: request._id.toString(),
				user: publicUser(target)
			});
		} catch (error) {
			// Both users sent a request at the same moment
			if (isDuplicateKeyError(error)) {
				res.status(409);
				throw new Error("A friend request between you already exists");
			}
			throw error;
		}
	}
);

// POST /api/friends/requests/:requestId/accept (recipient only)
const acceptFriendRequest = asyncHandler(async (req: Request<{ requestId: string }>, res) => {
	const me = req.user!;
	const id = requireObjectId(res, req.params.requestId, "requestId");
	const request = await Friendship.findOne({ _id: id, recipient: me._id, status: "pending" });
	if (!request) notFound(res, "Friend request not found");

	request.status = "accepted";
	request.acceptedAt = new Date();
	await request.save();

	emitFriendsUpdate(request.requester, { type: "request-accepted", user: me.displayName });
	emitFriendsUpdate(me._id, { type: "changed" });
	res.json({ status: "accepted" });
});

// POST /api/friends/requests/:requestId/decline (recipient only)
const declineFriendRequest = asyncHandler(async (req: Request<{ requestId: string }>, res) => {
	const me = req.user!;
	const id = requireObjectId(res, req.params.requestId, "requestId");
	const request = await Friendship.findOneAndDelete({ _id: id, recipient: me._id, status: "pending" });
	if (!request) notFound(res, "Friend request not found");

	// The sender's list updates quietly; they aren't told it was declined
	emitFriendsUpdate(request.requester, { type: "changed" });
	emitFriendsUpdate(me._id, { type: "changed" });
	res.json({ status: "declined" });
});

// DELETE /api/friends/requests/:requestId (sender only: cancel a pending request)
const cancelFriendRequest = asyncHandler(async (req: Request<{ requestId: string }>, res) => {
	const me = req.user!;
	const id = requireObjectId(res, req.params.requestId, "requestId");
	const request = await Friendship.findOneAndDelete({ _id: id, requester: me._id, status: "pending" });
	if (!request) notFound(res, "Friend request not found");

	emitFriendsUpdate(request.recipient, { type: "changed" });
	emitFriendsUpdate(me._id, { type: "changed" });
	res.json({ status: "cancelled" });
});

// DELETE /api/friends/:userId (either friend)
const removeFriend = asyncHandler(async (req: Request<{ userId: string }>, res) => {
	const me = req.user!;
	const userId = requireObjectId(res, req.params.userId, "userId");
	const friendship = await Friendship.findOneAndDelete({
		pairKey: pairKeyFor(me._id, userId),
		status: "accepted"
	});
	if (!friendship) notFound(res, "Friend not found");

	emitFriendsUpdate(userId, { type: "changed" });
	emitFriendsUpdate(me._id, { type: "changed" });
	res.json({ status: "removed" });
});

export {
	getFriends,
	sendFriendRequest,
	acceptFriendRequest,
	declineFriendRequest,
	cancelFriendRequest,
	removeFriend
};
