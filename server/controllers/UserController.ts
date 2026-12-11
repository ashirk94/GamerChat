import asyncHandler from "express-async-handler";
import type { Request } from "express";
import User, { type IUser } from "../models/UserModel.js";
import generateToken from "../utils/generateToken.js";

interface RegisterBody {
	displayName?: string;
	email?: string;
	password?: string;
}

interface LoginBody {
	email?: string;
	password?: string;
}

interface UpdateProfileBody {
	displayName?: string;
	fullName?: string;
	location?: string;
	bio?: string;
	phone?: string;
	email?: string;
	visibility?: string;
}

// Serializes a stored profile picture into a base64 payload for the client
function serializeProfilePicture(picture: IUser["profilePicture"]) {
	return picture && picture.data
		? {
				data: picture.data.toString("base64"),
				contentType: picture.contentType
			}
		: null;
}

// Registers a new user
const registerUser = asyncHandler(
	async (req: Request<object, unknown, RegisterBody>, res) => {
		const { displayName, email, password } = req.body;

		if (!displayName || !email || !password) {
			res.status(400);
			throw new Error("Please enter all fields to register");
		}

		const userExists = await User.findOne({ email });

		if (userExists) {
			res.status(400);
			throw new Error("User already exists");
		}

		const user = new User({ displayName, email, password });

		await user.save();

		generateToken(res, user._id);
		res.status(201).json({
			_id: user.id,
			email: user.email,
			displayName: user.displayName
		});
	}
);

// Login with email and password
const loginUser = asyncHandler(
	async (req: Request<object, unknown, LoginBody>, res) => {
		const { email, password } = req.body;
		const user = await User.findOne({ email });

		if (!user) {
			res.status(401);
			throw new Error("Invalid email or password");
		}

		const isMatch = await user.matchPassword(password ?? "");

		if (isMatch) {
			generateToken(res, user._id);
			res.status(201).json({
				_id: user.id,
				email: user.email,
				displayName: user.displayName,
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
		try {
			const user = await User.findById(req.user!._id);

			if (!user) {
				console.error("User not found with ID:", req.user!._id);
				res.status(404).json({ message: "User not found" });
				return;
			}

			user.displayName = req.body.displayName || user.displayName;
			user.fullName = req.body.fullName || user.fullName;
			user.location = req.body.location || user.location;
			user.bio = req.body.bio || user.bio;
			user.phone = req.body.phone || user.phone;
			user.email = req.body.email || user.email;
			user.visibility = req.body.visibility || user.visibility;

			if (req.file) {
				user.profilePicture = {
					data: req.file.buffer,
					contentType: req.file.mimetype
				};
			}

			const updatedUser = await user.save();

			res.json({
				_id: updatedUser._id,
				displayName: updatedUser.displayName,
				fullName: updatedUser.fullName,
				location: updatedUser.location,
				bio: updatedUser.bio,
				phone: updatedUser.phone,
				email: updatedUser.email,
				visibility: updatedUser.visibility,
				profilePicture: serializeProfilePicture(updatedUser.profilePicture)
			});
		} catch (error) {
			console.error("Error updating user profile:", error);
			res.status(500).send({
				message: "Internal Server Error",
				error: (error as Error).message
			});
		}
	}
);

const getUserProfile = asyncHandler(async (req, res, next) => {
	try {
		const user = await User.findById(req.user!._id);
		if (user) {
			res.json({
				_id: user._id,
				email: user.email,
				displayName: user.displayName,
				visibility: user.visibility,
				fullName: user.fullName,
				bio: user.bio,
				location: user.location,
				phone: user.phone,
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

const getUserByDisplayName = asyncHandler(
	async (req: Request<{ displayName: string }>, res) => {
		const user = await User.findOne({ displayName: req.params.displayName });

		if (user) {
			res.json(user);
		} else {
			res.status(404);
			throw new Error("User not found");
		}
	}
);

const getAllUsers = asyncHandler(async (req, res) => {
	const users = await User.find({});
	res.json(users);
});

export {
	registerUser,
	loginUser,
	logoutUser,
	updateUserProfile,
	getUserByDisplayName,
	getUserProfile,
	getAllUsers
};
