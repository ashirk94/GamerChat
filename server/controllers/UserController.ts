import asyncHandler from "express-async-handler";
import type { Request, Response } from "express";
import type { Types } from "mongoose";
import User, { findUserByDisplayName, findUserByUsername } from "../models/UserModel.js";
import Message from "../models/MessageModel.js";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";
import generateToken from "../utils/generateToken.js";
import { publicUser, serializeProfilePicture } from "../utils/publicUser.js";
import { isSkillLevel, parseGenresInput, escapeRegExp } from "../utils/gamerTags.js";
import { generateFriendCode, isValidUsername, normalizeUsername } from "../utils/handles.js";
import {
	isDuplicateKeyError,
	optionalString,
	requireString
} from "../utils/validation.js";

// Request bodies are untrusted: every field is validated before use.
interface RegisterBody {
	displayName?: unknown;
	username?: unknown;
	email?: unknown;
	password?: unknown;
}

interface LoginBody {
	email?: unknown;
	password?: unknown;
}

interface UpdateProfileBody {
	displayName?: unknown;
	fullName?: unknown;
	location?: unknown;
	bio?: unknown;
	phone?: unknown;
	email?: unknown;
	visibility?: unknown;
	skillLevel?: unknown;
	genres?: unknown;
	username?: unknown;
}


// Responds 400 if the display name already belongs to another user
async function assertDisplayNameAvailable(
	res: Response,
	displayName: string,
	exceptUserId?: Types.ObjectId
) {
	const existing = await findUserByDisplayName(displayName, "_id");
	if (existing && !(exceptUserId && existing._id.equals(exceptUserId))) {
		res.status(400);
		throw new Error("Display name is already taken");
	}
}

/** Validates a username from a request and responds 400 if it's malformed or taken. */
async function parseAvailableUsername(res: Response, value: unknown, exceptUserId?: Types.ObjectId) {
	const username = normalizeUsername(requireString(res, value, "username"));
	if (!isValidUsername(username)) {
		res.status(400);
		throw new Error("Usernames are 3-20 characters: letters, numbers, and underscores");
	}
	const existing = await findUserByUsername(username, "_id");
	if (existing && !(exceptUserId && existing._id.equals(exceptUserId))) {
		res.status(400);
		throw new Error("Username is already taken");
	}
	return username;
}

// Responds 400 if the email already belongs to another user
async function assertEmailAvailable(
	res: Response,
	email: string,
	exceptUserId?: Types.ObjectId
) {
	const existing = await User.findOne({ email }, "_id");
	if (existing && !(exceptUserId && existing._id.equals(exceptUserId))) {
		res.status(400);
		throw new Error("User already exists");
	}
}

// Messages reference users by display name, so a rename must carry their
// history with it (otherwise it is lost, and inherited by whoever takes the old name).
async function renameInMessages(oldName: string, newName: string) {
	await Message.updateMany({ sender: oldName }, { $set: { sender: newName } });
	await Message.updateMany(
		{ recipient: oldName },
		{ $set: { recipient: newName } }
	);
	await Message.updateMany(
		{ deletedBy: oldName },
		{ $set: { "deletedBy.$[name]": newName } },
		{ arrayFilters: [{ name: oldName }] }
	);
}

// Registers a new user
const registerUser = asyncHandler(
	async (req: Request<object, unknown, RegisterBody>, res) => {
		const { displayName, email, password } = req.body;

		if (!optionalString(displayName) || !optionalString(email) || !optionalString(password)) {
			res.status(400);
			throw new Error("Please enter all fields to register");
		}
		const name = (displayName as string).trim();

		await assertEmailAvailable(res, email as string);
		await assertDisplayNameAvailable(res, name);

		// Optional: without one, a username is derived from the display name
		const username =
			req.body.username === undefined || req.body.username === ""
				? undefined
				: await parseAvailableUsername(res, req.body.username);

		const user = new User({ displayName: name, email, password, username });

		try {
			await user.save();
		} catch (error) {
			// Unique indexes catch races between the checks above and the save
			if (isDuplicateKeyError(error)) {
				res.status(400);
				throw new Error("Email or display name is already taken");
			}
			throw error;
		}

		generateToken(res, user._id);
		res.status(201).json({
			_id: user.id,
			email: user.email,
			displayName: user.displayName,
			username: user.username
		});
	}
);

// Login with email and password
const loginUser = asyncHandler(
	async (req: Request<object, unknown, LoginBody>, res) => {
		const email = requireString(res, req.body.email, "email");
		const password = requireString(res, req.body.password, "password");
		const user = await User.findOne({ email }).select("+password");

		if (!user) {
			res.status(401);
			throw new Error("Invalid email or password");
		}

		const isMatch = await user.matchPassword(password);

		if (isMatch) {
			generateToken(res, user._id);
			res.status(201).json({
				_id: user.id,
				email: user.email,
				displayName: user.displayName,
				username: user.username,
				profilePicture: serializeProfilePicture(user.profilePicture)
			});
		} else {
			res.status(401);
			throw new Error("Invalid email or password");
		}
	}
);

const logoutUser = asyncHandler(async (req, res) => {
	res.cookie("jwt", "", {
		httpOnly: true,
		expires: new Date(0)
	});
	res.status(200).json({ message: "Logged out successfully" });
});

const updateUserProfile = asyncHandler(
	async (req: Request<object, unknown, UpdateProfileBody>, res) => {
		const user = await User.findById(req.user!._id);

		if (!user) {
			res.status(404);
			throw new Error("User not found");
		}

		const oldDisplayName = user.displayName;
		const newDisplayName = optionalString(req.body.displayName)?.trim();
		const newEmail = optionalString(req.body.email);

		if (newDisplayName && newDisplayName !== oldDisplayName) {
			await assertDisplayNameAvailable(res, newDisplayName, user._id);
			user.displayName = newDisplayName;
		}
		if (newEmail && newEmail !== user.email) {
			await assertEmailAvailable(res, newEmail, user._id);
			user.email = newEmail;
		}

		if (req.body.username !== undefined && req.body.username !== "") {
			const username = await parseAvailableUsername(res, req.body.username, user._id);
			if (username !== user.username) user.username = username;
		}

		user.fullName = optionalString(req.body.fullName) ?? user.fullName;
		user.location = optionalString(req.body.location) ?? user.location;
		user.bio = optionalString(req.body.bio) ?? user.bio;
		user.phone = optionalString(req.body.phone) ?? user.phone;
		user.visibility = optionalString(req.body.visibility) ?? user.visibility;

		// An empty string clears the skill level
		if (req.body.skillLevel !== undefined) {
			if (req.body.skillLevel === "") {
				user.skillLevel = undefined;
			} else if (isSkillLevel(req.body.skillLevel)) {
				user.skillLevel = req.body.skillLevel;
			} else {
				res.status(400);
				throw new Error("Unknown skill level");
			}
		}
		if (req.body.genres !== undefined) {
			const genres = parseGenresInput(req.body.genres);
			if (!genres) {
				res.status(400);
				throw new Error("genres must be a list of known genres");
			}
			user.genres = genres;
		}

		if (req.file) {
			user.profilePicture = {
				data: req.file.buffer,
				contentType: req.file.mimetype
			};
		}

		let updatedUser;
		try {
			updatedUser = await user.save();
		} catch (error) {
			if (isDuplicateKeyError(error)) {
				res.status(400);
				throw new Error("Email or display name is already taken");
			}
			throw error;
		}

		if (updatedUser.displayName !== oldDisplayName) {
			await renameInMessages(oldDisplayName, updatedUser.displayName);
		}

		res.json({
			_id: updatedUser._id,
			displayName: updatedUser.displayName,
			username: updatedUser.username,
			friendCode: updatedUser.friendCode,
			fullName: updatedUser.fullName,
			location: updatedUser.location,
			bio: updatedUser.bio,
			phone: updatedUser.phone,
			email: updatedUser.email,
			visibility: updatedUser.visibility,
			skillLevel: updatedUser.skillLevel ?? "",
			genres: updatedUser.genres,
			profilePicture: serializeProfilePicture(updatedUser.profilePicture)
		});
	}
);

const getUserProfile = asyncHandler(async (req, res, next) => {
	try {
		const user = await User.findById(req.user!._id);
		if (user) {
			// Accounts from before usernames and friend codes get them on first visit
			if (!user.username || !user.friendCode) await user.save();
			res.json({
				_id: user._id,
				email: user.email,
				displayName: user.displayName,
				username: user.username,
				friendCode: user.friendCode,
				visibility: user.visibility,
				fullName: user.fullName,
				bio: user.bio,
				location: user.location,
				phone: user.phone,
				skillLevel: user.skillLevel ?? "",
				genres: user.genres,
				profilePicture: serializeProfilePicture(user.profilePicture)
			});
		} else {
			res.status(404).send("User not found, cannot get user data");
		}
	} catch (error) {
		console.error("Error fetching user profile:", error);
		next(error); // Passes the error to the error handling middleware
	}
});

// Another user's profile, as the caller is allowed to see it. Name and picture
// are always visible; full name, bio, and location follow the user's visibility
// setting (Public: everyone, Friends Only: friends, Private: only themselves).
// Email and phone are never shown to other users.
const getUserByDisplayName = asyncHandler(
	async (req: Request<{ displayName: string }>, res) => {
		const me = req.user!;
		const fields = "displayName username profilePicture fullName bio location visibility skillLevel genres createdAt";
		// The profile URL is the display name; a username works too
		const user =
			(await findUserByDisplayName(req.params.displayName, fields)) ??
			(await findUserByUsername(normalizeUsername(req.params.displayName), fields));

		if (!user) {
			res.status(404);
			throw new Error("User not found");
		}

		const isSelf = user._id.equals(me._id);
		const friendship = isSelf
			? null
			: await Friendship.findOne({ pairKey: pairKeyFor(me._id, user._id) });

		let relationship: "self" | "friends" | "incoming" | "outgoing" | "none" = "none";
		if (isSelf) relationship = "self";
		else if (friendship?.status === "accepted") relationship = "friends";
		else if (friendship) relationship = friendship.requester.equals(me._id) ? "outgoing" : "incoming";

		const visibility = user.visibility || "Public";
		const canSeeDetails =
			isSelf ||
			visibility === "Public" ||
			(visibility === "Friends Only" && relationship === "friends");

		res.json({
			...publicUser(user),
			username: user.username,
			memberSince: user.createdAt,
			visibility,
			// Gaming tags are public, except for people who keep their profile private
			gamerTags:
				isSelf || visibility !== "Private"
					? { skillLevel: user.skillLevel ?? null, genres: user.genres ?? [] }
					: null,
			relationship,
			requestId:
				friendship && friendship.status === "pending" ? friendship._id.toString() : undefined,
			details: canSeeDetails
				? { fullName: user.fullName ?? "", bio: user.bio ?? "", location: user.location ?? "" }
				: null
		});
	}
);

// Directory of users for starting chats/groups: ids and display names only
const getAllUsers = asyncHandler(async (req, res) => {
	const users = await User.find({}, "displayName");
	res.json(users.map((user) => ({ _id: user._id, displayName: user.displayName })));
});

// Matches people by the start of their username or display name, for the
// "add a friend" box. Returns a handful of results, never the caller.
const searchUsers = asyncHandler(async (req, res) => {
	const raw = typeof req.query.q === "string" ? req.query.q.trim().replace(/^@/, "") : "";
	if (raw === "") {
		res.json([]);
		return;
	}
	const prefix = new RegExp(`^${escapeRegExp(raw.slice(0, 30))}`, "i");
	const users = await User.find(
		{ _id: { $ne: req.user!._id }, $or: [{ username: prefix }, { displayName: prefix }] },
		"displayName username profilePicture"
	)
		.sort({ displayName: 1 })
		.limit(6);

	res.json(users.map((user) => ({ ...publicUser(user), username: user.username ?? null })));
});

// Replaces your friend code, so an old one that was shared widely stops working
const resetFriendCode = asyncHandler(async (req, res) => {
	const user = await User.findById(req.user!._id);
	if (!user) {
		res.status(404);
		throw new Error("User not found");
	}
	user.friendCode = generateFriendCode();
	await user.save();
	res.json({ friendCode: user.friendCode });
});

export {
	searchUsers,
	resetFriendCode,
	registerUser,
	loginUser,
	logoutUser,
	updateUserProfile,
	getUserByDisplayName,
	getUserProfile,
	getAllUsers
};
