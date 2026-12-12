import { useContext, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { SocketContext } from "./socketContext";
import type { ServerToClientEvents } from "../types";

/**
 * Calls `handler` for every `event` the server sends. The handler is read
 * through a ref, so it always sees the latest component state without
 * resubscribing on every render.
 */
export function useSocketEvent<E extends keyof ServerToClientEvents>(
	event: E,
	handler: ServerToClientEvents[E]
): void {
	const socket = useContext(SocketContext);
	const handlerRef = useRef(handler);
	handlerRef.current = handler;

	useEffect(() => {
		if (!socket) return;
		// The public signature above is typed per event; socket.io's overloads
		// can't narrow a generic event name, so subscribe through the untyped API.
		const untyped = socket as unknown as Socket;
		const listener = (...args: unknown[]) =>
			(handlerRef.current as (...a: unknown[]) => void)(...args);
		untyped.on(event as string, listener);
		return () => {
			untyped.off(event as string, listener);
		};
	}, [socket, event]);
}
