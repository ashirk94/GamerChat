import asyncHandler from "express-async-handler";
import type { Request } from "express";
import Message from "../models/MessageModel.js";
import { findUserByDisplayName } from "../models/UserModel.js";
import { emitDirectMessage } from "../realtime.js";
import { areFriends } from "../utils/friends.js";
import { requireString } from "../utils/validation.js";

// All routes here run behind `protect`, so `req.user` is the authenticated caller.
// The caller's identity always comes from `req.user`, never from the request body,
// so a user can only read, send, or modify their own conversations.

interface SaveMessageBody {
	text?: unknown;
	recipient?: unknown;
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

		const message = new Message({
			user: sender._id,
			sender: sender.displayName,
			recipient: recipient.displayName,
			text,
			seen: false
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

export {
	saveMessage,
	getMessages,
	clearMessages,
	markMessagesAsSeen,
	deleteMessages
};
