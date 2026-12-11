import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import Group from "../models/GroupModel.js";
import User from "../models/UserModel.js";
import Message from "../models/MessageModel.js";

interface CreateGroupBody {
	name: string;
	userIds: string[];
}

interface AddUserBody {
	userId: string;
}

interface SendGroupMessageBody {
	message: string;
	sender: string;
}

const createGroup = async (
	req: Request<object, unknown, CreateGroupBody>,
	res: Response
) => {
	const { name, userIds } = req.body;

	try {
		const newGroup = new Group({
			name,
			users: userIds,
			createdBy: req.user!._id
		});

		const savedGroup = await newGroup.save();

		// Add the group reference to each user
		await User.updateMany(
			{ _id: { $in: userIds } },
			{ $push: { groups: savedGroup._id } }
		);

		res.status(201).json(savedGroup);
	} catch (error) {
		console.error("Error creating group:", error);
		res.status(500).json({ message: "Server error" });
	}
};

const getGroups = async (req: Request, res: Response) => {
	try {
		const groups = await Group.find({ users: req.user!._id });
		res.json(groups);
	} catch (error) {
		console.error("Error fetching groups:", error);
		res.status(500).json({ message: "Server Error" });
	}
};

const getGroupById = asyncHandler(async (req: Request<{ id: string }>, res) => {
	const group = await Group.findById(req.params.id).populate(
		"users",
		"displayName"
	);

	if (group) {
		res.json(group);
	} else {
		res.status(404);
		throw new Error("Group not found");
	}
});

const addUserToGroup = asyncHandler(
	async (req: Request<{ id: string }, unknown, AddUserBody>, res) => {
		const group = await Group.findById(req.params.id);

		if (!group) {
			res.status(404);
			throw new Error("Group not found");
		}

		const user = await User.findById(req.body.userId);

		if (!user) {
			res.status(404);
			throw new Error("User not found");
		}

		if (!group.users.some((id) => id.equals(user._id))) {
			group.users.push(user._id);
			await group.save();

			user.groups.push(group._id);
			await user.save();
		}

		res.status(200).json(group);
	}
);

const getGroupMessages = async (
	req: Request<{ groupId: string }>,
	res: Response
) => {
	const { groupId } = req.params;

	try {
		const messages = await Message.find({ recipientGroup: groupId }).populate(
			"user",
			"displayName"
		);
		res.status(200).json(messages);
	} catch (error) {
		console.error("Error fetching group messages:", error);
		res.status(500).json({ message: "Server error" });
	}
};

const sendMessageToGroup = async (
	req: Request<{ groupId: string }, unknown, SendGroupMessageBody>,
	res: Response
) => {
	const { message, sender } = req.body;
	const { groupId } = req.params;

	try {
		const group = await Group.findById(groupId);
		if (!group) {
			res.status(404).json({ message: "Group not found" });
			return;
		}

		const newMessage = new Message({
			user: req.user!._id,
			text: message,
			sender,
			recipientGroup: groupId,
			seen: false
		});

		await newMessage.save();

		group.messages.push(newMessage._id);
		await group.save();

		res.status(201).json(newMessage);
	} catch (error) {
		console.error("Error sending message to group:", error);
		res.status(500).json({ message: "Server error" });
	}
};

export {
	createGroup,
	getGroups,
	getGroupById,
	addUserToGroup,
	getGroupMessages,
	sendMessageToGroup
};
