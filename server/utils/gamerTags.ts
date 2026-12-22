// Shared vocabulary for grouping players and forum posts. Keep in sync with
// client/src/utils/gamerTags.ts.

export const SKILL_LEVELS = ["Beginner", "Casual", "Intermediate", "Advanced", "Competitive"] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const GENRES = [
	"Action & Adventure",
	"RPG",
	"MMO",
	"Shooter",
	"Battle Royale",
	"MOBA",
	"Strategy",
	"Fighting",
	"Sports & Racing",
	"Survival & Sandbox",
	"Horror",
	"Puzzle & Party",
	"Roguelike",
	"Simulation"
] as const;
export type Genre = (typeof GENRES)[number];

export const FORUM_CATEGORIES = ["looking-for-group", "game-talk", "general"] as const;
export type ForumCategory = (typeof FORUM_CATEGORIES)[number];

export const MAX_GENRES = 8;

export function isSkillLevel(value: unknown): value is SkillLevel {
	return typeof value === "string" && (SKILL_LEVELS as readonly string[]).includes(value);
}

export function isGenre(value: unknown): value is Genre {
	return typeof value === "string" && (GENRES as readonly string[]).includes(value);
}

export function isForumCategory(value: unknown): value is ForumCategory {
	return typeof value === "string" && (FORUM_CATEGORIES as readonly string[]).includes(value);
}

/** Returns a de-duplicated list if every entry is a known genre, otherwise null. */
export function parseGenres(value: unknown): Genre[] | null {
	if (!Array.isArray(value) || value.length > MAX_GENRES) return null;
	if (!value.every(isGenre)) return null;
	return [...new Set(value)];
}

/** Parses a genre list sent as a JSON string (multipart forms) or a real array (JSON bodies). */
export function parseGenresInput(value: unknown): Genre[] | null {
	if (typeof value === "string") {
		try {
			return parseGenres(JSON.parse(value));
		} catch {
			return null;
		}
	}
	return parseGenres(value);
}

export function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
