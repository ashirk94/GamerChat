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
}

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
		deletedBy: { type: [String], default: [] } // Array of users who have deleted the message
	},
	{ timestamps: true }
);

const Message = mongoose.model<IMessage>("Message", MessageSchema);

export default Message;
