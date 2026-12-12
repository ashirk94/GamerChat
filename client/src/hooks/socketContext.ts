import { createContext } from "react";
import type { Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "../types";

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** The app-wide real-time connection (null while logged out or connecting). */
export const SocketContext = createContext<ChatSocket | null>(null);
