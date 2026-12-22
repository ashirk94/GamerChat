import crypto from "node:crypto";

// Usernames are unique, lowercase handles (like @karim); display names are the
// friendlier, free-form names shown in the UI. Friend codes are short shareable
// codes (like AB3D-7KQ2) that let someone send you a friend request.

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

// No 0/O/1/I so codes are easy to read out loud
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const FRIEND_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/** Lowercases and strips a leading "@". */
export function normalizeUsername(value: string): string {
	return value.trim().replace(/^@/, "").toLowerCase();
}

export function isValidUsername(value: string): boolean {
	return USERNAME_PATTERN.test(value);
}

export function generateFriendCode(): string {
	const pick = () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
	const part = () => Array.from({ length: 4 }, pick).join("");
	return `${part()}-${part()}`;
}

/** Uppercases and checks the shape; returns null if it isn't a friend code. */
export function parseFriendCode(value: string): string | null {
	const code = value.trim().toUpperCase();
	return FRIEND_CODE_PATTERN.test(code) ? code : null;
}

/** A starting point for a username, made from a display name: "Jiwoo Kim!" becomes "jiwoo_kim". */
export function usernameFromDisplayName(displayName: string): string {
	const base = displayName
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.slice(0, 16);
	return base.length >= 3 ? base : `${base}_player`.slice(0, 16);
}
