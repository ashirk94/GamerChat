import jwt from "jsonwebtoken";
import type { Response } from "express";
import type { Types } from "mongoose";

export interface JwtPayload {
	id: string;
	/** Issued-at time in seconds, added by jsonwebtoken. */
	iat?: number;
}

export function getJwtSecret(): string {
	const secret = process.env.JWT_SECRET;
	if (!secret) {
		throw new Error("JWT_SECRET environment variable is not set");
	}
	return secret;
}

// Generates a JSON web token for authentication
function generateToken(res: Response, userId: Types.ObjectId | string): void {
	const token = jwt.sign({ id: userId.toString() }, getJwtSecret(), {
		expiresIn: "5d"
	});

	res.cookie("jwt", token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "strict",
		maxAge: 5 * 24 * 60 * 60 * 1000 // 5 days
	});
}

export default generateToken;
