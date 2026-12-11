import type { Response } from "express";

/**
 * Ensures a request value is a non-empty string, responding 400 otherwise.
 * Rejecting non-strings also blocks MongoDB operator injection
 * (e.g. `{ "$ne": null }` sent where a name is expected).
 */
export function requireString(res: Response, value: unknown, field: string): string {
	if (typeof value !== "string" || value.trim() === "") {
		res.status(400);
		throw new Error(`${field} must be a non-empty string`);
	}
	return value;
}

/** Returns the value if it is a non-empty string, otherwise undefined (for optional fields). */
export function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** True for MongoDB duplicate-key errors (unique index violations). */
export function isDuplicateKeyError(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		(error as { code?: number }).code === 11000
	);
}
