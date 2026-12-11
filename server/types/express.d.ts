import type { UserDocument } from "../models/UserModel.js";

declare global {
	namespace Express {
		interface Request {
			/** Set by the `protect` middleware for authenticated routes. */
			user?: UserDocument;
		}
	}
}

export {};
