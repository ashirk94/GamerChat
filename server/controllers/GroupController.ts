import asyncHandler from "express-async-handler";
import mongoose, { type Types } from "mongoose";
import type { Request, Response } from "express";
import Group, { type GroupDocument } from "../models/GroupModel.js";
import User, { type IUser } from "../models/UserModel.js";
import Message from "../models/MessageModel.js";
import { resolveReply } from "../utils/replies.js";
import {
	emitGroupMessage,
	emitGroupsUpdate,
	joinGroupRoom,
	leaveGroupRoom
} from "../realtime.js";
import { requireString } from "../utils/validation.js";
import { areFriends, friendsAmong } from "../utils/friends.js";
import { publicUser } from "../utils/publicUser.js";

// All routes here run behind `protect`. Only members of a group may see or change it.
// Rules: any member can add their own friends; only the owner (the creator, or
// whoever inherited the group) can rename it or remove members; anyone can leave.

const MAX_GROUP_NAME_LENGTH = 50;

interface CreateGroupBody {
	name?: unknown;
	userIds?: unknown;
}

interface AddUserBody {
	userId?: unknown;
}

interface RenameGroupBody {
	name?: unknown;
}

interface SendGroupMessageBody {
	message?: unknown;
	replyTo?: unknown;
}

type PublicFields = Pick<IUser, "displayName" | "profilePicture"> & { _id: Types.ObjectId };

function requireObjectId(res: Response, value: unknown, field: string): string {
	if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
		res.status(400);
		throw new Error(`${field} must be a valid id`);
	}
	return value;
}

function requireGroupName(res: Response, value: unknown): string {
	const name = requireString(res, value, "name").trim();
	if (name.length > MAX_GROUP_NAME_LENGTH) {
		res.status(400);
		throw new Error(`Group names can be at most ${MAX_GROUP_NAME_LENGTH} characters`);
	}
	return name;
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

/** The group's owner: its creator, or its first member for groups without one. */
function ownerOf(group: GroupDocument): Types.ObjectId | undefined {
	return group.createdBy ?? group.users[0];
}

function requireOwner(req: Request, res: Response, group: GroupDocument, action: string) {
	if (!ownerOf(group)?.equals(req.user!._id)) {
		res.status(403);
		throw new Error(`Only the group owner can ${action}`);
	}
}

/** Group details for the group page: members' public fields and the owner. */
async function groupDetails(group: GroupDocument) {
	const members = await User.find({ _id: { $in: group.users } }, "displayName profilePicture");
	return {
		_id: group._id.toString(),
		name: group.name,
		ownerId: ownerOf(group)?.toString() ?? null,
		members: (members as PublicFields[])
			.map(publicUser)
			.sort((a, b) => a.displayName.localeCompare(b.displayName))
	};
}

function otherMembers(group: GroupDocument, exclude: Types.ObjectId | string) {
	return group.users.filter((id) => !id.equals(exclude));
}

const createGroup = asyncHandler(
	async (req: Request<object, unknown, CreateGroupBody>, res) => {
		const me = req.user!;
		const name = requireGroupName(res, req.body.name);
		const { userIds } = req.body;

		if (!Array.isArray(userIds)) {
			res.status(400);
			throw new Error("userIds must be an array");
		}
		userIds.forEach((id) => requireObjectId(res, id, "userIds"));

		// You can only put your friends in a group (you are always a member)
		const others = [...new Set(userIds as string[])].filter((id) => id !== me._id.toString());
		const friends = await friendsAmong(me._id, others);
		if (others.some((id) => !friends.has(id))) {
			res.status(400);
			throw new Error("You can only add friends to a group");
		}

		const memberIds = [me._id, ...others.map((id) => new mongoose.Types.ObjectId(id))];
		const savedGroup = await new Group({
			name,
			users: memberIds,
			createdBy: me._id
		}).save();

		// Add the group reference to each member
		await User.updateMany({ _id: { $in: memberIds } }, { $push: { groups: savedGroup._id } });

		// Members who are online start receiving the group's messages immediately
		joinGroupRoom(memberIds, savedGroup._id);
		for (const id of others) {
			emitGroupsUpdate(id, { type: "added", groupId: savedGroup._id.toString(), groupName: name });
		}

		res.status(201).json(savedGroup);
	}
);

const getGroups = asyncHandler(async (req, res) => {
	const groups = await Group.find({ users: req.user!._id });
	res.json(groups);
});

const getGroupById = asyncHandler(async (req: Request<{ id: string }>, res) => {
	const group = await findGroupForMember(req, res, req.params.id);
	res.json(await groupDetails(group));
});

// PATCH /api/groups/:id { name } (owner only)
const renameGroup = asyncHandler(
	async (req: Request<{ id: string }, unknown, RenameGroupBody>, res) => {
		const group = await findGroupForMember(req, res, req.params.id);
		requireOwner(req, res, group, "rename it");

		group.name = requireGroupName(res, req.body.name);
		await group.save();

		for (const id of group.users) {
			emitGroupsUpdate(id, { type: "updated", groupId: group._id.toString(), groupName: group.name });
		}
		res.json(await groupDetails(group));
	}
);

// Any member may add one of their friends to the group
const addUserToGroup = asyncHandler(
	async (req: Request<{ id: string }, unknown, AddUserBody>, res) => {
		const group = await findGroupForMember(req, res, req.params.id);
		const userId = requireObjectId(res, req.body.userId, "userId");

		if (!(await areFriends(req.user!._id, userId))) {
			res.status(400);
			throw new Error("You can only add your friends to a group");
		}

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
			emitGroupsUpdate(user._id, { type: "added", groupId: group._id.toString(), groupName: group.name });
			for (const id of otherMembers(group, user._id)) {
				emitGroupsUpdate(id, { type: "updated", groupId: group._id.toString(), groupName: group.name });
			}
		}

		res.status(200).json(await groupDetails(group));
	}
);

// DELETE /api/groups/:id/members/:userId (owner only; use /leave to remove yourself)
const removeMember = asyncHandler(
	async (req: Request<{ id: string; userId: string }>, res) => {
		const group = await findGroupForMember(req, res, req.params.id);
		requireOwner(req, res, group, "remove members");
		const userId = requireObjectId(res, req.params.userId, "userId");

		if (req.user!._id.equals(userId)) {
			res.status(400);
			throw new Error("To remove yourself, leave the group instead");
		}
		if (!group.users.some((id) => id.equals(userId))) {
			res.status(404);
			throw new Error("That user isn't in this group");
		}

		group.users = group.users.filter((id) => !id.equals(userId));
		await group.save();
		await User.updateOne({ _id: userId }, { $pull: { groups: group._id } });

		leaveGroupRoom([userId], group._id);
		emitGroupsUpdate(userId, { type: "removed", groupId: group._id.toString(), groupName: group.name });
		for (const id of group.users) {
			emitGroupsUpdate(id, { type: "updated", groupId: group._id.toString(), groupName: group.name });
		}

		res.json(await groupDetails(group));
	}
);

// POST /api/groups/:id/leave (any member). Ownership passes to the next member;
// the last member to leave deletes the group and its messages.
const leaveGroup = asyncHandler(async (req: Request<{ id: string }>, res) => {
	const me = req.user!;
	const group = await findGroupForMember(req, res, req.params.id);
	const wasOwner = ownerOf(group)?.equals(me._id) ?? false;

	group.users = group.users.filter((id) => !id.equals(me._id));
	await User.updateOne({ _id: me._id }, { $pull: { groups: group._id } });
	leaveGroupRoom([me._id], group._id);
	emitGroupsUpdate(me._id, { type: "left", groupId: group._id.toString(), groupName: group.name });

	if (group.users.length === 0) {
		await Message.deleteMany({ recipientGroup: group._id.toString() });
		await group.deleteOne();
		res.json({ status: "left", deleted: true });
		return;
	}

	if (wasOwner) {
		group.createdBy = group.users[0];
	}
	await group.save();

	for (const id of group.users) {
		emitGroupsUpdate(id, { type: "updated", groupId: group._id.toString(), groupName: group.name });
	}
	res.json({ status: "left", deleted: false });
});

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
	async (req: Request<{ groupId: string }, unknown, SendGroupMessageBody>, res) => {
		const group = await findGroupForMember(req, res, req.params.groupId);
		const text = requireString(res, req.body.message, "message");

		const reply = await resolveReply(res, req.body.replyTo, { recipientGroup: group._id.toString() });

		// Sender identity comes from the authenticated user, never the request body
		const newMessage = new Message({
			user: req.user!._id,
			text,
			sender: req.user!.displayName,
			recipientGroup: group._id.toString(),
			seen: false,
			...reply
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
	renameGroup,
	addUserToGroup,
	removeMember,
	leaveGroup,
	getGroupMessages,
	deleteGroupHistory,
	sendMessageToGroup
};
