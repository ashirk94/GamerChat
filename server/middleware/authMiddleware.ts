import jwt from "jsonwebtoken";
import asyncHandler from "express-async-handler";
import User, { type UserDocument } from "../models/UserModel.js";
import { getJwtSecret, type JwtPayload } from "../utils/generateToken.js";

/**
 * Verifies a JWT and loads the user it belongs to (without the password hash).
 * Throws if the token is invalid or expired; resolves to null if the user no longer exists.
 * Shared by the REST `protect` middleware and the Socket.IO handshake.
 */
export async function getUserFromToken(token: string): Promise<UserDocument | null> {
	const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
	const user = await User.findById(decoded.id, "-password");

	// Resetting the password signs out every session that logged in before it
	if (user?.passwordChangedAt && (decoded.iat ?? 0) * 1000 < user.passwordChangedAt.getTime()) {
		return null;
	}
	return user;
}

const protect = asyncHandler(async (req, res, next) => {
	const token: string | undefined = req.cookies?.jwt;

	if (token) {
		try {
			// Queries the user with the id from the token
			const user = await getUserFromToken(token);

			if (!user) {
				console.error("User not found for token");
				res.status(404);
				throw new Error("User not found");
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
