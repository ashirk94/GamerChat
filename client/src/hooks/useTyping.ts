import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { SocketContext } from "./socketContext";
import { useSocketEvent } from "./useSocket";
import type { TypingConversation } from "../types";

const EXPIRE_MS = 5000; // a typing indicator disappears if no update arrives
const RESEND_MS = 2500; // how often "still typing" is re-sent
const IDLE_MS = 3000; // stop signalling after this long without a keystroke

/** Where `names` are typing: `direct:<name>` or `group:<id>`. */
export const typingKey = (conversation: TypingConversation) =>
	conversation.type === "direct" ? `direct:${conversation.displayName}` : `group:${conversation.groupId}`;

/** Who is typing right now, by conversation (see `typingKey`). */
export function useTypers(): Record<string, string[]> {
	const [typers, setTypers] = useState<Record<string, string[]>>({});
	const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

	useEffect(() => {
		const active = timers.current;
		return () => active.forEach(clearTimeout);
	}, []);

	useSocketEvent("typing", ({ displayName, groupId, typing }) => {
		const key = groupId ? `group:${groupId}` : `direct:${displayName}`;
		const timerKey = `${key}|${displayName}`;
		clearTimeout(timers.current.get(timerKey));

		const remove = () =>
			setTypers((current) => {
				const names = (current[key] ?? []).filter((n) => n !== displayName);
				const next = { ...current };
				if (names.length > 0) next[key] = names;
				else delete next[key];
				return next;
			});

		if (!typing) return remove();
		setTypers((current) =>
			(current[key] ?? []).includes(displayName)
				? current
				: { ...current, [key]: [...(current[key] ?? []), displayName] }
		);
		timers.current.set(timerKey, setTimeout(remove, EXPIRE_MS));
	});

	return typers;
}

/**
 * Tells the other people in `conversation` that you're typing. Call `typed()` on
 * every keystroke and `stop()` when you send or leave.
 */
export function useTypingSignal(conversation: TypingConversation | null) {
	const socket = useContext(SocketContext);
	const lastSent = useRef(0);
	const idleTimer = useRef<ReturnType<typeof setTimeout>>();
	const active = useRef<TypingConversation | null>(null);

	const send = useCallback(
		(target: TypingConversation, typing: boolean) => socket?.emit("typing", { conversation: target, typing }),
		[socket]
	);

	const stop = useCallback(() => {
		clearTimeout(idleTimer.current);
		if (active.current) send(active.current, false);
		active.current = null;
		lastSent.current = 0;
	}, [send]);

	const typed = useCallback(() => {
		if (!conversation) return;
		const now = Date.now();
		if (!active.current || now - lastSent.current > RESEND_MS) {
			send(conversation, true);
			lastSent.current = now;
		}
		active.current = conversation;
		clearTimeout(idleTimer.current);
		idleTimer.current = setTimeout(stop, IDLE_MS);
	}, [conversation, send, stop]);

	// Switching conversations (or leaving) ends the signal
	const key = conversation ? typingKey(conversation) : "";
	useEffect(() => stop, [key, stop]);

	return { typed, stop };
}

/** "alice is typing…", "alice and bob are typing…", "Several people are typing…" */
export function typingText(names: string[] = []): string {
	if (names.length === 0) return "";
	if (names.length === 1) return `${names[0]} is typing…`;
	if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
	return "Several people are typing…";
}
