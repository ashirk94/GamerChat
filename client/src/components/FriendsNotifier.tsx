import { toast } from "react-toastify";
import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../reduxStore";
import { apiSlice } from "../slices/apiSlice";
import { useSocketEvent } from "../hooks/useSocket";
import type { FriendsEvent } from "../types";

/**
 * Keeps friend data fresh app-wide: when the server says the user's friends or
 * requests changed, refetch them, and show a notification for new requests and
 * acceptances. Renders nothing.
 */
function FriendsNotifier() {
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

	return null;
}

export default FriendsNotifier;
