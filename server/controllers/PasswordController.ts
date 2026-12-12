import crypto from "node:crypto";
import asyncHandler from "express-async-handler";
import type { Request } from "express";
import User from "../models/UserModel.js";
import { appUrl, sendMail } from "../utils/mailer.js";
import { requireString } from "../utils/validation.js";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
export const MIN_PASSWORD_LENGTH = 8;

const GENERIC_RESPONSE = {
	message: "If an account exists for that email, we've sent a link to reset the password."
};

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

// POST /api/users/forgot-password { email }
// Always responds the same way, so it can't be used to find out who has an account.
const forgotPassword = asyncHandler(
	async (req: Request<object, unknown, { email?: unknown }>, res) => {
		const email = requireString(res, req.body.email, "email").trim();
		const user = await User.findOne({ email });

		if (user) {
			// Only a hash is stored; the token itself exists only in the email
			const token = crypto.randomBytes(32).toString("hex");
			user.passwordResetTokenHash = hashToken(token);
			user.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
			await user.save();

			const link = `${appUrl()}/reset-password/${token}`;
			await sendMail({
				to: user.email,
				subject: "Reset your GamerChat password",
				text:
					`Hi ${user.displayName},\n\n` +
					`Someone (hopefully you) asked to reset your GamerChat password. ` +
					`Use this link within the next hour:\n\n${link}\n\n` +
					`If you didn't ask for this, you can ignore this email; your password won't change.`,
				html:
					`<p>Hi ${escapeHtml(user.displayName)},</p>` +
					`<p>Someone (hopefully you) asked to reset your GamerChat password. ` +
					`Use this link within the next hour:</p>` +
					`<p><a href="${link}">Reset my password</a></p>` +
					`<p>If you didn't ask for this, you can ignore this email; your password won't change.</p>`
			});
		}

		res.json(GENERIC_RESPONSE);
	}
);

// POST /api/users/reset-password { token, password }
const resetPassword = asyncHandler(
	async (req: Request<object, unknown, { token?: unknown; password?: unknown }>, res) => {
		const token = requireString(res, req.body.token, "token");
		const password = requireString(res, req.body.password, "password");

		if (password.length < MIN_PASSWORD_LENGTH) {
			res.status(400);
			throw new Error(`Passwords must be at least ${MIN_PASSWORD_LENGTH} characters`);
		}

		const user = await User.findOne({
			passwordResetTokenHash: hashToken(token),
			passwordResetExpires: { $gt: new Date() }
		}).select("+passwordResetTokenHash +passwordResetExpires");

		if (!user) {
			res.status(400);
			throw new Error("This reset link is invalid or has expired. Please request a new one.");
		}

		user.password = password; // hashed by the pre-save hook
		user.passwordResetTokenHash = undefined; // single use
		user.passwordResetExpires = undefined;
		// Sign out every existing session. Backdated by a second because login
		// tokens record their issue time in whole seconds.
		user.passwordChangedAt = new Date(Date.now() - 1000);
		await user.save();

		res.json({ message: "Your password has been reset. You can now log in." });
	}
);

function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export { forgotPassword, resetPassword };
