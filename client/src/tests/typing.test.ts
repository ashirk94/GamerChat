import { typingKey, typingText } from "../hooks/useTyping";
import { summarizeReactions } from "../utils/reactions";

describe("typingText", () => {
	test("describes who is typing", () => {
		expect(typingText([])).toBe("");
		expect(typingText(undefined)).toBe("");
		expect(typingText(["alice"])).toBe("alice is typing\u2026");
		expect(typingText(["alice", "bob"])).toBe("alice and bob are typing\u2026");
		expect(typingText(["a", "b", "c"])).toBe("Several people are typing\u2026");
	});

	test("keys direct chats by the other person and groups by id", () => {
		expect(typingKey({ type: "direct", displayName: "bob" })).toBe("direct:bob");
		expect(typingKey({ type: "group", groupId: "g1" })).toBe("group:g1");
	});
});

describe("summarizeReactions", () => {
	test("counts per emoji and marks your own", () => {
		expect(
			summarizeReactions(
				[
					{ emoji: "\u{1F525}", user: "a" },
					{ emoji: "\u{1F44D}", user: "b" },
					{ emoji: "\u{1F525}", user: "b" }
				],
				"a"
			)
		).toEqual([
			{ emoji: "\u{1F525}", count: 2, mine: true },
			{ emoji: "\u{1F44D}", count: 1, mine: false }
		]);
		expect(summarizeReactions(undefined, "a")).toEqual([]);
	});
});
