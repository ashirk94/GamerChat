import asyncHandler from "express-async-handler";
import mongoose from "mongoose";
import type { Request, Response } from "express";
import Group from "../models/GroupModel.js";
import User from "../models/UserModel.js";
import Message from "../models/MessageModel.js";
import { emitGroupMessage, joinGroupRoom } from "../realtime.js";
import { requireString } from "../utils/validation.js";

// All routes here run behind `protect`. Only members of a group may see or change it.

interface CreateGroupBody {
	name?: unknown;
	userIds?: unknown;
}

interface AddUserBody {
	userId?: unknown;
}

interface SendGroupMessageBody {
	message?: unknown;
}

function requireObjectId(res: Response, value: unknown, field: string): string {
	if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
		res.status(400);
		throw new Error(`${field} must be a valid id`);
	}
	return value;
}

/**
 * Loads a group the authenticated user belongs to.
 * Non-members get the same 404 as a missing group, so group ids can't be probed.
 */
async function findGroupForMember(req: Request, res: Response, groupId: unknown) {
	const id = requireObjectId(res, groupId, "groupId");
	const group = await Group.findOne({ _id: id, users: req.user!._id });
	if (!group) {
		res.status(404);
		throw new Error("Group not found");
	}
	return group;
}

const createGroup = asyncHandler(
	async (req: Request<object, unknown, CreateGroupBody>, res) => {
		const name = requireString(res, req.body.name, "name");
		const { userIds } = req.body;

		if (!Array.isArray(userIds)) {
			res.status(400);
			throw new Error("userIds must be an array");
		}
		userIds.forEach((id) => requireObjectId(res, id, "userIds"));

		// The creator is always a member; drop duplicates and ids of nonexistent users
		const requested = [...new Set([req.user!._id.toString(), ...(userIds as string[])])];
		const existing = await User.find({ _id: { $in: requested } }, "_id");
		const memberIds = existing.map((user) => user._id);

		const savedGroup = await new Group({
			name,
			users: memberIds,
			createdBy: req.user!._id
		}).save();

		// Add the group reference to each member
		await User.updateMany(
			{ _id: { $in: memberIds } },
			{ $push: { groups: savedGroup._id } }
		);

		// Members who are online start receiving the group's messages immediately
		joinGroupRoom(memberIds, savedGroup._id);

		res.status(201).json(savedGroup);
	}
);

const getGroups = asyncHandler(async (req, res) => {
	const groups = await Group.find({ users: req.user!._id });
	res.json(groups);
});

const getGroupById = asyncHandler(async (req: Request<{ id: string }>, res) => {
	const group = await findGroupForMember(req, res, req.params.id);
	await group.populate("users", "displayName");
	res.json(group);
});

// Any member may add another user to the group
const addUserToGroup = asyncHandler(
	async (req: Request<{ id: string }, unknown, AddUserBody>, res) => {
		const group = await findGroupForMember(req, res, req.params.id);
		const userId = requireObjectId(res, req.body.userId, "userId");

		const user = await User.findById(userId);

		if (!user) {
			res.status(404);
			throw new Error("User not found");
		}

		if (!group.users.some((id) => id.equals(user._id))) {
			group.users.push(user._id);
			await group.save();

			user.groups.push(group._id);
			await user.save();

			joinGroupRoom([user._id], group._id);
		}

		res.status(200).json(group);
	}
);

const getGroupMessages = asyncHandler(
	async (req: Request<{ groupId: string }>, res) => {
		const group = await findGroupForMember(req, res, req.params.groupId);
		const messages = await Message.find({
			recipientGroup: group._id.toString(),
			deletedBy: { $ne: req.user!.displayName } // Exclude history the user deleted
		})
			.sort({ createdAt: 1 })
			.populate("user", "displayName");
		res.status(200).json(messages);
	}
);

// Hide the group's current history for the caller only (like deleting a direct
// chat). The caller stays a member and still receives new messages.
const deleteGroupHistory = asyncHandler(
	async (req: Request<{ groupId: string }>, res) => {
		const group = await findGroupForMember(req, res, req.params.groupId);
		await Message.updateMany(
			{ recipientGroup: group._id.toString() },
			{ $addToSet: { deletedBy: req.user!.displayName } }
		);
		res.status(200).json({ message: "Group chat history deleted for user." });
	}
);

const sendMessageToGroup = asyncHandler(
	async (
		req: Request<{ groupId: string }, unknown, SendGroupMessageBody>,
		res
	) => {
		const group = await findGroupForMember(req, res, req.params.groupId);
		const text = requireString(res, req.body.message, "message");

		// Sender identity comes from the authenticated user, never the request body
		const newMessage = new Message({
			user: req.user!._id,
			text,
			sender: req.user!.displayName,
			recipientGroup: group._id.toString(),
			seen: false
		});

		await newMessage.save();

		group.messages.push(newMessage._id);
		await group.save();

		// Broadcast only after the message is safely stored
		emitGroupMessage(newMessage, group._id);
		res.status(201).json(newMessage);
	}
);

export {
	createGroup,
	getGroups,
	getGroupById,
	addUserToGroup,
	getGroupMessages,
	deleteGroupHistory,
	sendMessageToGroup
};
