// Keep in sync with REACTION_EMOJI in server/models/MessageModel.ts
export const REACTION_EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🔥", "🎮"] as const;

/** Groups reactions by emoji, in the order they were first used. */
export function summarizeReactions(
	reactions: { emoji: string; user: string }[] = [],
	myId: string
): { emoji: string; count: number; mine: boolean }[] {
	const byEmoji = new Map<string, { emoji: string; count: number; mine: boolean }>();
	for (const { emoji, user } of reactions) {
		const entry = byEmoji.get(emoji) ?? { emoji, count: 0, mine: false };
		entry.count += 1;
		entry.mine ||= user === myId;
		byEmoji.set(emoji, entry);
	}
	return [...byEmoji.values()];
}
