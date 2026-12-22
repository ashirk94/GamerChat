import asyncHandler from "express-async-handler";
import mongoose, { type Types } from "mongoose";
import type { Request, Response } from "express";
import ForumPost, { POST_BODY_MAX, POST_TITLE_MAX } from "../models/ForumPostModel.js";
import ForumReply, { REPLY_BODY_MAX } from "../models/ForumReplyModel.js";
import User, { type IUser } from "../models/UserModel.js";
import { publicUser } from "../utils/publicUser.js";
import { optionalString, requireString } from "../utils/validation.js";
import {
	escapeRegExp,
	isForumCategory,
	isGenre,
	isSkillLevel,
	parseGenres,
	SKILL_LEVELS
} from "../utils/gamerTags.js";

// All routes here run behind `protect`; the caller is always req.user.

const PAGE_SIZE = 15;
type Author = Pick<IUser, "displayName" | "profilePicture"> & { _id: Types.ObjectId };
const AUTHOR_FIELDS = "displayName profilePicture";

// Accounts that were deleted leave their posts behind
const DELETED_USER = { _id: "", displayName: "Deleted user", profilePicture: null };
const serializeAuthor = (author: Author | null) => (author ? publicUser(author) : DELETED_USER);

function requireObjectId(res: Response, value: unknown, field: string): string {
	if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
		res.status(400);
		throw new Error(`${field} must be a valid id`);
	}
	return value;
}

function requireLength(res: Response, text: string, field: string, max: number): string {
	const trimmed = text.trim();
	if (trimmed.length > max) {
		res.status(400);
		throw new Error(`${field} can be at most ${max} characters`);
	}
	return trimmed;
}

/** A single query-string value as a string, ignoring arrays and objects. */
const queryString = (value: unknown): string | undefined => optionalString(value)?.trim();

function serializePost(post: {
	_id: Types.ObjectId;
	author: Author | null;
	title: string;
	body?: string;
	category: string;
	game?: string;
	genres: string[];
	skillLevel: string;
	replyCount: number;
	lastActivityAt: Date;
	createdAt?: Date;
}) {
	return {
		_id: post._id.toString(),
		author: serializeAuthor(post.author),
		title: post.title,
		body: post.body,
		category: post.category,
		game: post.game ?? "",
		genres: post.genres,
		skillLevel: post.skillLevel,
		replyCount: post.replyCount,
		lastActivityAt: post.lastActivityAt,
		createdAt: post.createdAt
	};
}

// GET /api/forum/posts?category=&genre=&skill=&q=&page=
const listPosts = asyncHandler(async (req, res) => {
	const filter: Record<string, unknown> = {};

	const category = queryString(req.query.category);
	if (category) {
		if (!isForumCategory(category)) {
			res.status(400);
			throw new Error("Unknown category");
		}
		filter.category = category;
	}

	const genre = queryString(req.query.genre);
	if (genre) {
		if (!isGenre(genre)) {
			res.status(400);
			throw new Error("Unknown genre");
		}
		filter.genres = genre;
	}

	// Filtering by skill also shows posts open to any skill level
	const skill = queryString(req.query.skill);
	if (skill) {
		if (!isSkillLevel(skill)) {
			res.status(400);
			throw new Error("Unknown skill level");
		}
		filter.skillLevel = { $in: [skill, "Any"] };
	}

	const q = queryString(req.query.q);
	if (q) {
		const pattern = new RegExp(escapeRegExp(q.slice(0, 80)), "i");
		filter.$or = [{ title: pattern }, { game: pattern }];
	}

	const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
	const [total, posts] = await Promise.all([
		ForumPost.countDocuments(filter),
		ForumPost.find(filter, "-body")
			.populate<{ author: Author | null }>("author", AUTHOR_FIELDS)
			.sort({ lastActivityAt: -1 })
			.skip((page - 1) * PAGE_SIZE)
			.limit(PAGE_SIZE)
	]);

	res.json({
		posts: posts.map(serializePost),
		total,
		page,
		pages: Math.max(1, Math.ceil(total / PAGE_SIZE))
	});
});

interface CreatePostBody {
	title?: unknown;
	body?: unknown;
	category?: unknown;
	game?: unknown;
	genres?: unknown;
	skillLevel?: unknown;
}

// POST /api/forum/posts
const createPost = asyncHandler(async (req: Request<object, unknown, CreatePostBody>, res) => {
	const title = requireLength(res, requireString(res, req.body.title, "title"), "title", POST_TITLE_MAX);
	const body = requireLength(res, requireString(res, req.body.body, "body"), "body", POST_BODY_MAX);

	if (!isForumCategory(req.body.category)) {
		res.status(400);
		throw new Error("category must be one of: looking-for-group, game-talk, general");
	}

	const genres = req.body.genres === undefined ? [] : parseGenres(req.body.genres);
	if (!genres) {
		res.status(400);
		throw new Error("genres must be a list of known genres");
	}

	const skillLevel = req.body.skillLevel ?? "Any";
	if (skillLevel !== "Any" && !isSkillLevel(skillLevel)) {
		res.status(400);
		throw new Error(`skillLevel must be "Any" or one of: ${SKILL_LEVELS.join(", ")}`);
	}

	const game = optionalString(req.body.game)?.trim();
	if (game && game.length > 60) {
		res.status(400);
		throw new Error("game can be at most 60 characters");
	}

	const post = await ForumPost.create({
		author: req.user!._id,
		title,
		body,
		category: req.body.category,
		game,
		genres,
		skillLevel
	});
	res.status(201).json({ _id: post._id.toString() });
});

// GET /api/forum/posts/:postId: the post and all of its replies
const getPost = asyncHandler(async (req: Request<{ postId: string }>, res) => {
	const id = requireObjectId(res, req.params.postId, "postId");
	const post = await ForumPost.findById(id).populate<{ author: Author | null }>("author", AUTHOR_FIELDS);
	if (!post) {
		res.status(404);
		throw new Error("Post not found");
	}

	const replies = await ForumReply.find({ post: post._id })
		.populate<{ author: Author | null }>("author", AUTHOR_FIELDS)
		.sort({ createdAt: 1 });

	res.json({
		post: serializePost(post),
		replies: replies.map((reply) => ({
			_id: reply._id.toString(),
			author: serializeAuthor(reply.author),
			body: reply.body,
			createdAt: reply.createdAt
		}))
	});
});

// POST /api/forum/posts/:postId/replies { body }
const createReply = asyncHandler(
	async (req: Request<{ postId: string }, unknown, { body?: unknown }>, res) => {
		const id = requireObjectId(res, req.params.postId, "postId");
		const body = requireLength(res, requireString(res, req.body.body, "body"), "body", REPLY_BODY_MAX);

		const post = await ForumPost.findById(id, "_id");
		if (!post) {
			res.status(404);
			throw new Error("Post not found");
		}

		const reply = await ForumReply.create({ post: post._id, author: req.user!._id, body });
		await ForumPost.updateOne({ _id: post._id }, { $inc: { replyCount: 1 }, lastActivityAt: new Date() });
		res.status(201).json({ _id: reply._id.toString() });
	}
);

// DELETE /api/forum/posts/:postId (author only)
const deletePost = asyncHandler(async (req: Request<{ postId: string }>, res) => {
	const id = requireObjectId(res, req.params.postId, "postId");
	const post = await ForumPost.findOneAndDelete({ _id: id, author: req.user!._id });
	if (!post) {
		res.status(404);
		throw new Error("Post not found");
	}
	await ForumReply.deleteMany({ post: post._id });
	res.json({ status: "deleted" });
});

// DELETE /api/forum/posts/:postId/replies/:replyId (author only)
const deleteReply = asyncHandler(async (req: Request<{ postId: string; replyId: string }>, res) => {
	const postId = requireObjectId(res, req.params.postId, "postId");
	const replyId = requireObjectId(res, req.params.replyId, "replyId");
	const reply = await ForumReply.findOneAndDelete({ _id: replyId, post: postId, author: req.user!._id });
	if (!reply) {
		res.status(404);
		throw new Error("Reply not found");
	}
	await ForumPost.updateOne({ _id: postId }, { $inc: { replyCount: -1 } });
	res.json({ status: "deleted" });
});

// GET /api/forum/players?skill=&genre=&q=
// Players who have set a skill level or favorite genres. Private profiles are left out.
const listPlayers = asyncHandler(async (req, res) => {
	const filter: Record<string, unknown> = {
		visibility: { $ne: "Private" },
		$and: [{ $or: [{ skillLevel: { $in: SKILL_LEVELS } }, { "genres.0": { $exists: true } }] }]
	};

	const skill = queryString(req.query.skill);
	if (skill) {
		if (!isSkillLevel(skill)) {
			res.status(400);
			throw new Error("Unknown skill level");
		}
		filter.skillLevel = skill;
	}

	const genre = queryString(req.query.genre);
	if (genre) {
		if (!isGenre(genre)) {
			res.status(400);
			throw new Error("Unknown genre");
		}
		filter.genres = genre;
	}

	const q = queryString(req.query.q);
	if (q) filter.displayName = new RegExp(escapeRegExp(q.slice(0, 40)), "i");

	const players = await User.find(filter, "displayName profilePicture skillLevel genres")
		.sort({ displayName: 1 })
		.limit(200);

	res.json(
		players.map((player) => ({
			...publicUser(player),
			skillLevel: player.skillLevel ?? null,
			genres: player.genres ?? []
		}))
	);
});

export { listPosts, createPost, getPost, createReply, deletePost, deleteReply, listPlayers };
