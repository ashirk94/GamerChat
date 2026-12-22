// Vocabulary for grouping players and forum posts. Keep in sync with
// server/utils/gamerTags.ts.
import type { ForumCategory } from "../types";

export const SKILL_LEVELS = ["Beginner", "Casual", "Intermediate", "Advanced", "Competitive"] as const;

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

export const MAX_GENRES = 8;

export const CATEGORIES: { value: ForumCategory; label: string; description: string }[] = [
	{ value: "looking-for-group", label: "Looking for group", description: "Find people to play with" },
	{ value: "game-talk", label: "Game talk", description: "Tips, reviews, and recommendations" },
	{ value: "general", label: "General", description: "Anything else" }
];

export const categoryLabel = (value: string) => CATEGORIES.find((c) => c.value === value)?.label ?? value;

export const skillClass = (level: string) => `skill-${level.toLowerCase()}`;
