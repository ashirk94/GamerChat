import { createContext, useContext } from "react";

export interface Presence {
	/** True if this friend is online right now. */
	isOnline: (userId: string) => boolean;
}

/** Online status of the user's friends (nobody is online while logged out or connecting). */
export const PresenceContext = createContext<Presence>({ isOnline: () => false });

export const usePresence = () => useContext(PresenceContext);
