import mongoose, { Schema, type HydratedDocument, type Types } from "mongoose";

export const REPLY_BODY_MAX = 3000;

export interface IForumReply {
	post: Types.ObjectId;
	author: Types.ObjectId;
	body: string;
	createdAt?: Date;
}

export type ForumReplyDocument = HydratedDocument<IForumReply>;

const ForumReplySchema = new Schema<IForumReply>(
	{
		post: { type: Schema.Types.ObjectId, ref: "ForumPost", required: true, index: true },
		author: { type: Schema.Types.ObjectId, ref: "User", required: true },
		body: { type: String, required: true, trim: true, maxlength: REPLY_BODY_MAX }
	},
	{ timestamps: true }
);

const ForumReply = mongoose.model<IForumReply>("ForumReply", ForumReplySchema);

export default ForumReply;
