import asyncHandler from "express-async-handler";
import type { Request } from "express";
import Message, { REACTION_EMOJI } from "../models/MessageModel.js";
import Group from "../models/GroupModel.js";
import mongoose from "mongoose";
import { findUserByDisplayName } from "../models/UserModel.js";
import { emitDirectMessage, emitMessageUpdate, groupRoom, userRoom } from "../realtime.js";
import { resolveReply } from "../utils/replies.js";
import { areFriends } from "../utils/friends.js";
import { requireString } from "../utils/validation.js";

// All routes here run behind `protect`, so `req.user` is the authenticated caller.
// The caller's identity always comes from `req.user`, never from the request body,
// so a user can only read, send, or modify their own conversations.

interface SaveMessageBody {
	text?: unknown;
	recipient?: unknown;
	replyTo?: unknown;
}

interface ConversationBody {
	recipient?: unknown;
}

// Save a message sent by the authenticated user
const saveMessage = asyncHandler(
	async (req: Request<object, unknown, SaveMessageBody>, res) => {
		const sender = req.user!;
		const text = requireString(res, req.body.text, "text");
		const recipientName = requireString(res, req.body.recipient, "recipient");

		const recipient = await findUserByDisplayName(recipientName, "displayName");
		if (!recipient) {
			res.status(404);
			throw new Error("Recipient not found");
		}

		// Direct messages are only allowed between friends
		if (!(await areFriends(sender._id, recipient._id))) {
			res.status(403);
			throw new Error(
				`You can only message friends. Send ${recipient.displayName} a friend request first.`
			);
		}

		// A reply must quote a message from this same conversation
		const reply = await resolveReply(res, req.body.replyTo, {
			recipientGroup: { $exists: false },
			$or: [
				{ sender: sender.displayName, recipient: recipient.displayName },
				{ sender: recipient.displayName, recipient: sender.displayName }
			]
		});

		const message = new Message({
			user: sender._id,
			sender: sender.displayName,
			recipient: recipient.displayName,
			text,
			seen: false,
			...reply
		});
		const savedMessage = await message.save();

		// Broadcast only after the message is safely stored
		emitDirectMessage(savedMessage, sender._id, recipient._id);
		res.status(201).json(savedMessage);
	}
);

// Get the authenticated user's messages
const getMessages = asyncHandler(
	async (req: Request<{ displayName: string }>, res) => {
		const displayName = req.user!.displayName;

		if (req.params.displayName !== displayName) {
			res.status(403);
			throw new Error("Not authorized to read another user's messages");
		}

		const messages = await Message.find({
			$or: [{ sender: displayName }, { recipient: displayName }],
			deletedBy: { $ne: displayName } // Exclude messages deleted by the user
		}).sort({ createdAt: 1 }); // Sort by creation time
		res.status(200).json(messages);
	}
);

// Permanently clear the conversation between the authenticated user and a recipient
const clearMessages = asyncHandler(
	async (req: Request<object, unknown, ConversationBody>, res) => {
		const displayName = req.user!.displayName;
		const recipient = requireString(res, req.body.recipient, "recipient");

		await Message.deleteMany({
			$or: [
				{ sender: displayName, recipient },
				{ sender: recipient, recipient: displayName }
			]
		});
		res.status(200).json({ message: "Chat history cleared." });
	}
);

// Mark messages the recipient sent to the authenticated user as seen
const markMessagesAsSeen = asyncHandler(
	async (req: Request<object, unknown, ConversationBody>, res) => {
		const displayName = req.user!.displayName;
		const recipient = requireString(res, req.body.recipient, "recipient");

		await Message.updateMany(
			{ sender: recipient, recipient: displayName, seen: false },
			{ seen: true }
		);
		res.status(200).json({ message: "Messages marked as seen." });
	}
);

// Hide the conversation with a recipient for the authenticated user only
const deleteMessages = asyncHandler(
	async (req: Request<object, unknown, ConversationBody>, res) => {
		const displayName = req.user!.displayName;
		const recipient = requireString(res, req.body.recipient, "recipient");

		await Message.updateMany(
			{
				$or: [
					{ sender: displayName, recipient },
					{ sender: recipient, recipient: displayName }
				]
			},
			{ $addToSet: { deletedBy: displayName } } // Add the user to the deletedBy array
		);
		res.status(200).json({ message: "Chat history deleted for user." });
	}
);

// PUT /api/messages/:messageId/reactions { emoji }: adds your reaction, or
// removes it if you already reacted with that emoji
const toggleReaction = asyncHandler(
	async (req: Request<{ messageId: string }, unknown, { emoji?: unknown }>, res) => {
		const me = req.user!;
		const { messageId } = req.params;
		if (!mongoose.isValidObjectId(messageId)) {
			res.status(400);
			throw new Error("messageId must be a valid id");
		}
		const emoji = requireString(res, req.body.emoji, "emoji");
		if (!(REACTION_EMOJI as readonly string[]).includes(emoji)) {
			res.status(400);
			throw new Error("That emoji isn't available");
		}

		const message = await Message.findById(messageId);
		if (!message || message.deletedBy.includes(me.displayName)) {
			res.status(404);
			throw new Error("Message not found");
		}

		// Only people in the conversation may react, and the update goes only to them
		let rooms: string[];
		if (message.recipientGroup) {
			const group = await Group.exists({ _id: message.recipientGroup, users: me._id });
			if (!group) {
				res.status(404);
				throw new Error("Message not found");
			}
			rooms = [groupRoom(message.recipientGroup)];
		} else {
			const isSender = message.sender === me.displayName;
			if (!isSender && message.recipient !== me.displayName) {
				res.status(404);
				throw new Error("Message not found");
			}
			const other = await findUserByDisplayName(
				(isSender ? message.recipient : message.sender) ?? "",
				"_id"
			);
			rooms = [userRoom(me._id), ...(other ? [userRoom(other._id)] : [])];
		}

		const index = message.reactions.findIndex((r) => r.emoji === emoji && r.user.equals(me._id));
		if (index >= 0) message.reactions.splice(index, 1);
		else message.reactions.push({ emoji, user: me._id });
		await message.save();

		emitMessageUpdate(message, rooms);
		res.json(message);
	}
);

export {
	toggleReaction,
	saveMessage,
	getMessages,
	clearMessages,
	markMessagesAsSeen,
	deleteMessages
};
