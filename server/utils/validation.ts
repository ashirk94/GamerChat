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
