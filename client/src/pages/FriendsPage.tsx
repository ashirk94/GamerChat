import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Container, Form, Modal, Spinner } from "react-bootstrap";
import { FaCheck, FaCommentDots, FaTimes, FaUserMinus, FaUserPlus, FaUserFriends } from "react-icons/fa";
import { toast } from "react-toastify";
import Avatar from "../components/Avatar";
import Loader from "../components/Loader";
import { useAppSelector } from "../reduxStore";
import {
	useAcceptFriendRequestMutation,
	useCancelFriendRequestMutation,
	useDeclineFriendRequestMutation,
	useGetFriendsQuery,
	useRemoveFriendMutation,
	useSendFriendRequestMutation
} from "../slices/friendsApiSlice";
import { useGetAllUsersQuery } from "../slices/usersApiSlice";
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
	const currentUser = useAppSelector((state) => state.auth.userInfo)!;

	const { data, isLoading, error } = useGetFriendsQuery();
	const { data: allUsers = [] } = useGetAllUsersQuery();
	const [sendRequest, { isLoading: isSending }] = useSendFriendRequestMutation();
	const [acceptRequest] = useAcceptFriendRequestMutation();
	const [declineRequest] = useDeclineFriendRequestMutation();
	const [cancelRequest] = useCancelFriendRequestMutation();
	const [removeFriend] = useRemoveFriendMutation();

	const [newFriendName, setNewFriendName] = useState("");
	const [addError, setAddError] = useState<string | null>(null);
	const [filter, setFilter] = useState("");
	const [pendingRemoval, setPendingRemoval] = useState<Friend | null>(null);

	const friends = useMemo(() => data?.friends ?? [], [data]);
	const incoming = data?.incoming ?? [];
	const outgoing = data?.outgoing ?? [];

	// Suggestions for "Add a friend": everyone you aren't already connected to
	const suggestions = useMemo(() => {
		const connected = new Set([
			currentUser.displayName,
			...friends.map((f) => f.displayName),
			...(data?.incoming ?? []).map((r) => r.user.displayName),
			...(data?.outgoing ?? []).map((r) => r.user.displayName)
		]);
		return allUsers.filter((user) => !connected.has(user.displayName));
	}, [allUsers, friends, data, currentUser.displayName]);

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

	const handleAddFriend = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const name = newFriendName.trim();
		if (!name) return;
		try {
			const result = await sendRequest(name).unwrap();
			setNewFriendName("");
			setAddError(null);
			toast.success(
				result.status === "accepted"
					? `You and ${result.user.displayName} are now friends`
					: `Friend request sent to ${result.user.displayName}`
			);
		} catch (err) {
			setAddError(getErrorMessage(err) ?? "Couldn't send the request. Please try again.");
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
				<Form onSubmit={handleAddFriend} className="add-friend-form" noValidate>
					<Form.Control
						type="text"
						placeholder="Enter a display name"
						aria-label="Display name"
						list="friend-suggestions"
						autoComplete="off"
						value={newFriendName}
						isInvalid={Boolean(addError)}
						onChange={(e) => {
							setNewFriendName(e.target.value);
							setAddError(null);
						}}
					/>
					<datalist id="friend-suggestions">
						{suggestions.map((user) => (
							<option key={user._id} value={user.displayName} />
						))}
					</datalist>
					<Button type="submit" disabled={isSending || newFriendName.trim() === ""}>
						{isSending ? (
							<Spinner size="sm" className="me-2" aria-hidden="true" />
						) : (
							<FaUserPlus className="me-2" />
						)}
						Send request
					</Button>
				</Form>
				{addError && (
					<div className="add-friend-error" role="alert">
						{addError}
					</div>
				)}
			</section>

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
								<Avatar name={friend.displayName} src={pictureUrl(friend.profilePicture)} size={48} />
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
