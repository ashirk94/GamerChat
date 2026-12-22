import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge, Button, Container, Modal } from "react-bootstrap";
import {
	FaCheck,
	FaCommentDots,
	FaLock,
	FaPen,
	FaTimes,
	FaUserMinus,
	FaUserPlus
} from "react-icons/fa";
import { toast } from "react-toastify";
import Avatar from "../components/Avatar";
import GamerTags from "../components/GamerTags";
import Loader from "../components/Loader";
import { useGetPublicProfileQuery } from "../slices/usersApiSlice";
import {
	useAcceptFriendRequestMutation,
	useCancelFriendRequestMutation,
	useDeclineFriendRequestMutation,
	useRemoveFriendMutation,
	useSendFriendRequestMutation
} from "../slices/friendsApiSlice";
import { getErrorMessage } from "../utils/errorMessage";
import type { PublicProfile } from "../types";

function memberSinceLabel(date?: string): string | null {
	if (!date) return null;
	return `Member since ${new Date(date).toLocaleDateString([], { month: "long", year: "numeric" })}`;
}

function hiddenDetailsMessage(profile: PublicProfile): string {
	return profile.visibility === "Private"
		? `${profile.displayName} keeps their profile private.`
		: `Only ${profile.displayName}'s friends can see their details.`;
}

const UserProfilePage = () => {
	const { displayName = "" } = useParams();
	const navigate = useNavigate();
	const { data: profile, isLoading, error } = useGetPublicProfileQuery(displayName);

	const [sendRequest, { isLoading: isSending }] = useSendFriendRequestMutation();
	const [acceptRequest] = useAcceptFriendRequestMutation();
	const [declineRequest] = useDeclineFriendRequestMutation();
	const [cancelRequest] = useCancelFriendRequestMutation();
	const [removeFriend] = useRemoveFriendMutation();
	const [confirmingRemoval, setConfirmingRemoval] = useState(false);

	const run = async (action: () => Promise<unknown>, success?: string) => {
		try {
			await action();
			if (success) toast.success(success);
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Something went wrong. Please try again.");
		}
	};

	if (isLoading) {
		return (
			<div className="page-loader">
				<Loader />
			</div>
		);
	}

	if (error || !profile) {
		return (
			<div className="error-state">
				<div className="error-code">404</div>
				<h1 className="h3">User not found</h1>
				<p>Nobody goes by &ldquo;{displayName}&rdquo;.</p>
				<Link to="/friends" className="btn btn-primary mt-2">
					Back to friends
				</Link>
			</div>
		);
	}

	const name = profile.displayName;
	const picture = profile.profilePicture
		? `data:${profile.profilePicture.contentType};base64,${profile.profilePicture.data}`
		: null;

	const actions = (() => {
		switch (profile.relationship) {
			case "self":
				return (
					<Link to="/profile" className="btn btn-ghost">
						<FaPen className="me-2" size={12} />
						Edit profile
					</Link>
				);
			case "friends":
				return (
					<>
						<Button onClick={() => navigate("/chat", { state: { openDirect: name } })}>
							<FaCommentDots className="me-2" />
							Message
						</Button>
						<Button
							variant="ghost"
							onClick={() => setConfirmingRemoval(true)}
							aria-label={`Remove ${name} from friends`}>
							<FaUserMinus />
						</Button>
					</>
				);
			case "incoming":
				return (
					<>
						<Button
							onClick={() =>
								run(() => acceptRequest(profile.requestId!).unwrap(), `You and ${name} are now friends`)
							}>
							<FaCheck className="me-2" />
							Accept request
						</Button>
						<Button variant="ghost" onClick={() => run(() => declineRequest(profile.requestId!).unwrap())}>
							Decline
						</Button>
					</>
				);
			case "outgoing":
				return (
					<Button variant="ghost" onClick={() => run(() => cancelRequest(profile.requestId!).unwrap())}>
						<FaTimes className="me-2" />
						Cancel request
					</Button>
				);
			default:
				return (
					<Button
						disabled={isSending}
						onClick={() => run(() => sendRequest(name).unwrap(), `Friend request sent to ${name}`)}>
						<FaUserPlus className="me-2" />
						Add friend
					</Button>
				);
		}
	})();

	const status = {
		self: "This is you",
		friends: "Friends",
		incoming: `${name} sent you a friend request`,
		outgoing: "Friend request sent",
		none: null
	}[profile.relationship];

	return (
		<Container className="profile-page">
			<article className="profile-card">
				<div className="profile-banner" />
				<div className="profile-body">
					<div className="profile-identity">
						<Avatar name={name} src={picture} size={104} />
						<div className="min-w-0">
							<h1 className="profile-name text-truncate">{name}</h1>
							<div className="profile-email">
								{profile.username && <span className="me-2">@{profile.username}</span>}
								{status && (
									<Badge bg="secondary" className="me-2 profile-status">
										{status}
									</Badge>
								)}
								{memberSinceLabel(profile.memberSince)}
							</div>
						</div>
						<div className="profile-actions d-flex gap-2">{actions}</div>
					</div>

					{profile.gamerTags && (profile.gamerTags.skillLevel || profile.gamerTags.genres.length > 0) && (
						<>
							<h2 className="profile-section-title">Gaming</h2>
							<GamerTags skillLevel={profile.gamerTags.skillLevel} genres={profile.gamerTags.genres} />
						</>
					)}

					<h2 className="profile-section-title">About</h2>
					{profile.details ? (
						<dl className="profile-details">
							{[
								{ label: "Full Name", value: profile.details.fullName },
								{ label: "Location", value: profile.details.location },
								{ label: "Bio", value: profile.details.bio, wide: true }
							].map(({ label, value, wide }) => (
								<div key={label} className={wide ? "wide" : undefined}>
									<dt>{label}</dt>
									<dd className={value ? undefined : "empty"}>{value || "Not set"}</dd>
								</div>
							))}
						</dl>
					) : (
						<div className="panel-empty">
							<span className="chat-empty-icon">
								<FaLock />
							</span>
							<p>{hiddenDetailsMessage(profile)}</p>
						</div>
					)}
				</div>
			</article>

			<Modal show={confirmingRemoval} onHide={() => setConfirmingRemoval(false)} centered>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						Remove friend?
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					{name} will be removed from your friends, and you won&apos;t be able to message each
					other until you&apos;re friends again.
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={() => setConfirmingRemoval(false)}>
						Cancel
					</Button>
					<Button
						variant="danger"
						onClick={() => {
							setConfirmingRemoval(false);
							run(() => removeFriend(profile._id).unwrap(), `Removed ${name} from your friends`);
						}}>
						Remove
					</Button>
				</Modal.Footer>
			</Modal>
		</Container>
	);
};

export default UserProfilePage;
