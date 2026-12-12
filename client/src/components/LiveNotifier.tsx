import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../reduxStore";
import { apiSlice } from "../slices/apiSlice";
import { useSocketEvent } from "../hooks/useSocket";
import type { FriendsEvent, GroupsEvent } from "../types";

/**
 * Keeps friend and group data fresh app-wide: when the server says something
 * changed, refetch it, and show a notification for the events people care
 * about (new requests, acceptances, being added to or removed from a group).
 * Renders nothing.
 */
function LiveNotifier() {
	const dispatch = useAppDispatch();
	const navigate = useNavigate();

	useSocketEvent("friends-updated", (event: FriendsEvent) => {
		dispatch(apiSlice.util.invalidateTags(["Friends"]));

		if (event.type === "request-received" && event.user) {
			toast.info(`${event.user} sent you a friend request`, {
				onClick: () => navigate("/friends")
			});
		} else if (event.type === "request-accepted" && event.user) {
			toast.success(`${event.user} accepted your friend request`, {
				onClick: () => navigate("/friends")
			});
		}
	});

	useSocketEvent("groups-updated", (event: GroupsEvent) => {
		dispatch(apiSlice.util.invalidateTags(["Groups"]));

		if (event.type === "added" && event.groupName) {
			toast.info(`You were added to ${event.groupName}`, {
				onClick: () => navigate("/chat", { state: { openGroup: event.groupId } })
			});
		} else if (event.type === "removed" && event.groupName) {
			toast.info(`You were removed from ${event.groupName}`);
		}
	});

	return null;
}

export default LiveNotifier;
