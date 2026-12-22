import mongoose from "mongoose";
import type { Response } from "express";
import Message, { REPLY_PREVIEW_LENGTH } from "../models/MessageModel.js";

/**
 * Validates the optional `replyTo` of a new message and returns what to store.
 * The message being replied to must belong to the same conversation, so nobody
 * can quote a private message into a chat it was never part of.
 * `inConversation` is a MongoDB filter matching only that conversation's messages.
 */
export async function resolveReply(
	res: Response,
	replyTo: unknown,
	inConversation: Record<string, unknown>
): Promise<{ replyTo: mongoose.Types.ObjectId; replyPreview: { sender: string; text: string } } | null> {
	if (replyTo === undefined || replyTo === null || replyTo === "") return null;
	if (typeof replyTo !== "string" || !mongoose.isValidObjectId(replyTo)) {
		res.status(400);
		throw new Error("replyTo must be a valid message id");
	}
	const original = await Message.findOne({ _id: replyTo, ...inConversation }, "sender text");
	if (!original) {
		res.status(404);
		throw new Error("The message you're replying to was not found");
	}
	return {
		replyTo: original._id,
		replyPreview: { sender: original.sender ?? "", text: original.text.slice(0, REPLY_PREVIEW_LENGTH) }
	};
}
