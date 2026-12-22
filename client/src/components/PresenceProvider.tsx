import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PresenceContext } from "../hooks/presenceContext";
import { SocketContext } from "../hooks/socketContext";
import { useSocketEvent } from "../hooks/useSocket";

/**
 * Tracks which of your friends are online, from the server's snapshot and live
 * updates. Re-asks for a snapshot when your friends list changes.
 */
function PresenceProvider({ children }: { children: ReactNode }) {
	const socket = useContext(SocketContext);
	const [online, setOnline] = useState<Set<string>>(new Set());

	useEffect(() => {
		if (!socket) setOnline(new Set());
	}, [socket]);

	useSocketEvent("presence-snapshot", (ids) => setOnline(new Set(ids)));
	useSocketEvent("presence-updated", ({ userId, online: isOnline }) =>
		setOnline((current) => {
			const next = new Set(current);
			if (isOnline) next.add(userId);
			else next.delete(userId);
			return next;
		})
	);
	useSocketEvent("friends-updated", () => socket?.emit("presence-request"));

	const isOnline = useCallback((userId: string) => online.has(userId), [online]);
	const value = useMemo(() => ({ isOnline }), [isOnline]);

	return <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>;
}

export default PresenceProvider;
