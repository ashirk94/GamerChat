import mongoose, { Schema, type HydratedDocument, type Types } from "mongoose";
import { FORUM_CATEGORIES, GENRES, SKILL_LEVELS, type ForumCategory } from "../utils/gamerTags.js";

export const POST_TITLE_MAX = 120;
export const POST_BODY_MAX = 5000;

export interface IForumPost {
	author: Types.ObjectId;
	title: string;
	body: string;
	category: ForumCategory;
	/** Optional game the thread is about, e.g. "Valorant". */
	game?: string;
	genres: string[];
	/** The skill level the post is aimed at; "Any" if it doesn't matter. */
	skillLevel: string;
	replyCount: number;
	lastActivityAt: Date;
	createdAt?: Date;
	updatedAt?: Date;
}

export type ForumPostDocument = HydratedDocument<IForumPost>;

const ForumPostSchema = new Schema<IForumPost>(
	{
		author: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
		title: { type: String, required: true, trim: true, maxlength: POST_TITLE_MAX },
		body: { type: String, required: true, trim: true, maxlength: POST_BODY_MAX },
		category: { type: String, enum: FORUM_CATEGORIES, required: true },
		game: { type: String, trim: true, maxlength: 60 },
		genres: { type: [{ type: String, enum: GENRES }], default: [] },
		skillLevel: { type: String, enum: [...SKILL_LEVELS, "Any"], default: "Any" },
		replyCount: { type: Number, default: 0 },
		lastActivityAt: { type: Date, default: Date.now, index: true }
	},
	{ timestamps: true }
);

const ForumPost = mongoose.model<IForumPost>("ForumPost", ForumPostSchema);

export default ForumPost;
