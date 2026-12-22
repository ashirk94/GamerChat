import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Container, Form, Modal } from "react-bootstrap";
import { FaCheck, FaCommentDots, FaTimes, FaUserMinus, FaUserFriends } from "react-icons/fa";
import { toast } from "react-toastify";
import AddFriendBox, { type ConnectionStatus } from "../components/AddFriendBox";
import Avatar from "../components/Avatar";
import FriendCodeCard from "../components/FriendCodeCard";
import { usePresence } from "../hooks/presenceContext";
import Loader from "../components/Loader";
import {
	useAcceptFriendRequestMutation,
	useCancelFriendRequestMutation,
	useDeclineFriendRequestMutation,
	useGetFriendsQuery,
	useRemoveFriendMutation,
	useSendFriendRequestMutation
} from "../slices/friendsApiSlice";
import { getErrorMessage } from "../utils/errorMessage";
import type { Friend, ProfilePicture, UserSummary } from "../types";

const pictureUrl = (picture?: ProfilePicture | null) =>
	picture ? `data:${picture.contentType};base64,${picture.data}` : null;

function friendsSinceLabel(date?: string): string {
	if (!date) return "Friends";
	return `Friends since ${new Date(date).toLocaleDateString([], { month: "short", year: "numeric" })}`;
}

const FriendsPage = () => {
	const navigate = useNavigate();
	const { isOnline } = usePresence();

	const { data, isLoading, error } = useGetFriendsQuery();
	const [sendRequest, { isLoading: isSending }] = useSendFriendRequestMutation();
	const [acceptRequest] = useAcceptFriendRequestMutation();
	const [declineRequest] = useDeclineFriendRequestMutation();
	const [cancelRequest] = useCancelFriendRequestMutation();
	const [removeFriend] = useRemoveFriendMutation();

	const [addError, setAddError] = useState<string | null>(null);
	const [filter, setFilter] = useState("");
	const [pendingRemoval, setPendingRemoval] = useState<Friend | null>(null);

	const friends = useMemo(() => data?.friends ?? [], [data]);
	const incoming = useMemo(() => data?.incoming ?? [], [data]);
	const outgoing = useMemo(() => data?.outgoing ?? [], [data]);

	// Who you're already connected to, so search results can show it
	const connections = useMemo(() => {
		const map: Record<string, ConnectionStatus> = {};
		for (const f of friends) map[f.displayName] = "friend";
		for (const r of incoming) map[r.user.displayName] = "incoming";
		for (const r of outgoing) map[r.user.displayName] = "outgoing";
		return map;
	}, [friends, incoming, outgoing]);

	const visibleFriends = friends.filter((friend) =>
		friend.displayName.toLowerCase().includes(filter.trim().toLowerCase())
	);

	const run = async (action: () => Promise<unknown>, success?: string) => {
		try {
			await action();
			if (success) toast.success(success);
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Something went wrong. Please try again.");
		}
	};

	// Sends a request to a friend code, username, or display name
	const handleAddFriend = async (identifier: string): Promise<boolean> => {
		try {
			const result = await sendRequest(identifier).unwrap();
			setAddError(null);
			toast.success(
				result.status === "accepted"
					? `You and ${result.user.displayName} are now friends`
					: `Friend request sent to ${result.user.displayName}`
			);
			return true;
		} catch (err) {
			setAddError(getErrorMessage(err) ?? "Couldn't send the request. Please try again.");
			return false;
		}
	};

	const openChat = (user: UserSummary) => {
		navigate("/chat", { state: { openDirect: user.displayName } });
	};

	const confirmRemoval = async () => {
		if (!pendingRemoval) return;
		const friend = pendingRemoval;
		setPendingRemoval(null);
		await run(() => removeFriend(friend._id).unwrap(), `Removed ${friend.displayName} from your friends`);
	};

	if (isLoading) {
		return (
			<div className="page-loader">
				<Loader />
			</div>
		);
	}

	return (
		<Container className="friends-page">
			<div className="page-heading">
				<div>
					<h1>Friends</h1>
					<p>
						{friends.length === 1 ? "1 friend" : `${friends.length} friends`}
						{incoming.length > 0 && ` · ${incoming.length} waiting for your reply`}
					</p>
				</div>
			</div>

			{error && <Alert variant="danger">Couldn&apos;t load your friends. Please refresh the page.</Alert>}

			<section className="panel" aria-labelledby="add-friend-heading">
				<h2 id="add-friend-heading" className="panel-title">
					Add a friend
				</h2>
				<AddFriendBox
					connections={connections}
					onSubmit={handleAddFriend}
					isSending={isSending}
					error={addError}
					onChange={() => setAddError(null)}
				/>
			</section>

			<FriendCodeCard />

			{(incoming.length > 0 || outgoing.length > 0) && (
				<section className="panel" aria-labelledby="requests-heading">
					<h2 id="requests-heading" className="panel-title">
						Requests
					</h2>
					<ul className="person-list">
						{incoming.map((request) => (
							<li key={request.requestId} className="person-row">
								<Avatar
									name={request.user.displayName}
									src={pictureUrl(request.user.profilePicture)}
									size={40}
								/>
								<div className="person-info">
									<Link to={`/u/${encodeURIComponent(request.user.displayName)}`} className="person-name person-link">
										{request.user.displayName}
									</Link>
									<span className="person-meta">Wants to be your friend</span>
								</div>
								<div className="person-actions">
									<Button
										size="sm"
										onClick={() =>
											run(
												() => acceptRequest(request.requestId).unwrap(),
												`You and ${request.user.displayName} are now friends`
											)
										}>
										<FaCheck className="me-1" /> Accept
									</Button>
									<Button
										size="sm"
										variant="ghost"
										onClick={() => run(() => declineRequest(request.requestId).unwrap())}>
										Decline
									</Button>
								</div>
							</li>
						))}
						{outgoing.map((request) => (
							<li key={request.requestId} className="person-row">
								<Avatar
									name={request.user.displayName}
									src={pictureUrl(request.user.profilePicture)}
									size={40}
								/>
								<div className="person-info">
									<Link to={`/u/${encodeURIComponent(request.user.displayName)}`} className="person-name person-link">
										{request.user.displayName}
									</Link>
									<span className="person-meta">Request sent</span>
								</div>
								<div className="person-actions">
									<Button
										size="sm"
										variant="ghost"
										onClick={() => run(() => cancelRequest(request.requestId).unwrap())}
										aria-label={`Cancel request to ${request.user.displayName}`}>
										<FaTimes className="me-1" /> Cancel
									</Button>
								</div>
							</li>
						))}
					</ul>
				</section>
			)}

			<section className="panel" aria-labelledby="friends-heading">
				<div className="panel-header">
					<h2 id="friends-heading" className="panel-title">
						All friends
					</h2>
					{friends.length > 5 && (
						<Form.Control
							type="search"
							size="sm"
							placeholder="Search friends"
							aria-label="Search friends"
							className="friend-filter"
							value={filter}
							onChange={(e) => setFilter(e.target.value)}
						/>
					)}
				</div>

				{friends.length === 0 ? (
					<div className="panel-empty">
						<span className="chat-empty-icon">
							<FaUserFriends />
						</span>
						<p>No friends yet. Send a request above to get started.</p>
					</div>
				) : (
					<ul className="friend-grid">
						{visibleFriends.map((friend) => (
							<li key={friend._id} className="friend-card">
								<Avatar name={friend.displayName} src={pictureUrl(friend.profilePicture)} size={48} online={isOnline(friend._id)} />
								<div className="person-info">
									<Link to={`/u/${encodeURIComponent(friend.displayName)}`} className="person-name person-link">
										{friend.displayName}
									</Link>
									<span className="person-meta">{friendsSinceLabel(friend.friendsSince)}</span>
								</div>
								<div className="person-actions">
									<Button
										size="sm"
										onClick={() => openChat(friend)}
										aria-label={`Message ${friend.displayName}`}>
										<FaCommentDots className="me-1" /> Message
									</Button>
									<button
										type="button"
										className="btn-icon"
										onClick={() => setPendingRemoval(friend)}
										aria-label={`Remove ${friend.displayName}`}
										title="Remove friend">
										<FaUserMinus />
									</button>
								</div>
							</li>
						))}
						{visibleFriends.length === 0 && (
							<li className="panel-empty">No friends match &ldquo;{filter}&rdquo;.</li>
						)}
					</ul>
				)}
			</section>

			<Modal show={Boolean(pendingRemoval)} onHide={() => setPendingRemoval(null)} centered>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						Remove friend?
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					{pendingRemoval?.displayName} will be removed from your friends, and you won&apos;t be
					able to message each other until you&apos;re friends again.
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={() => setPendingRemoval(null)}>
						Cancel
					</Button>
					<Button variant="danger" onClick={confirmRemoval}>
						Remove
					</Button>
				</Modal.Footer>
			</Modal>
		</Container>
	);
};

export default FriendsPage;
