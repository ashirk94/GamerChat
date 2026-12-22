import mongoose, { Schema, type HydratedDocument, type Types } from "mongoose";

export interface IMessage {
	user: Types.ObjectId;
	text: string;
	sender?: string;
	recipient?: string;
	recipientGroup?: string;
	seen?: boolean;
	timestamp: Date;
	deletedBy: string[]; // Display names of users who have deleted the message
	reactions: { emoji: string; user: Types.ObjectId }[];
	replyTo?: Types.ObjectId;
	replyPreview?: { sender: string; text: string };
}

/** The emoji people can react with. */
export const REACTION_EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎮"] as const;
export const REPLY_PREVIEW_LENGTH = 140;

export type MessageDocument = HydratedDocument<IMessage>;

// Message model
const MessageSchema = new Schema<IMessage>(
	{
		user: { type: Schema.Types.ObjectId, required: true, ref: "User" },
		text: { type: String, required: true },
		sender: String,
		recipient: String,
		recipientGroup: String,
		seen: Boolean,
		timestamp: {
			type: Date,
			default: Date.now
		},
		deletedBy: { type: [String], default: [] }, // Array of users who have deleted the message
		reactions: {
			type: [
				{
					emoji: { type: String, required: true },
					user: { type: Schema.Types.ObjectId, ref: "User", required: true },
					_id: false
				}
			],
			default: []
		},
		replyTo: { type: Schema.Types.ObjectId, ref: "Message" },
		replyPreview: { type: { sender: String, text: String, _id: false }, default: undefined }
	},
	{ timestamps: true }
);

const Message = mongoose.model<IMessage>("Message", MessageSchema);

export default Message;
