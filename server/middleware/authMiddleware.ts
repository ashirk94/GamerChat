import jwt from "jsonwebtoken";
import asyncHandler from "express-async-handler";
import User from "../models/UserModel.js";
import { getJwtSecret, type JwtPayload } from "../utils/generateToken.js";

const protect = asyncHandler(async (req, res, next) => {
	const token: string | undefined = req.cookies?.jwt;

	if (token) {
		try {
			const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
			const userId = decoded.id;

			// Queries the user with the id from the token
			const user = await User.findById(userId).select("-password");

			if (!user) {
				console.error("User not found for ID:", userId);
				res.status(404);
				throw new Error(`User not found for ID: ${userId}`);
			}
			req.user = user;
			next();
		} catch (error) {
			console.error("Token verification failed:", error);
			res.status(401);
			throw new Error("Not authorized, token failed");
		}
	} else {
		console.error("No token found");
		res.status(401);
		throw new Error("Not authorized, no token");
	}
});

export { protect };
