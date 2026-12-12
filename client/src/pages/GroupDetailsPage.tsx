import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Badge, Button, Container, Form, Modal } from "react-bootstrap";
import { FaCommentDots, FaHashtag, FaSignOutAlt, FaUserPlus } from "react-icons/fa";
import { toast } from "react-toastify";
import Avatar from "../components/Avatar";
import Loader from "../components/Loader";
import { useAppSelector } from "../reduxStore";
import {
	useAddUserToGroupMutation,
	useGetGroupDetailsQuery,
	useLeaveGroupMutation,
	useRemoveGroupMemberMutation,
	useRenameGroupMutation
} from "../slices/groupsApiSlice";
import { useGetFriendsQuery } from "../slices/friendsApiSlice";
import { getErrorMessage } from "../utils/errorMessage";
import type { ProfilePicture } from "../types";

const pictureUrl = (picture?: ProfilePicture | null) =>
	picture ? `data:${picture.contentType};base64,${picture.data}` : null;

const GroupDetailsPage = () => {
	const { groupId = "" } = useParams();
	const navigate = useNavigate();
	const currentUser = useAppSelector((state) => state.auth.userInfo)!;

	const { data: group, isLoading, error } = useGetGroupDetailsQuery(groupId);
	const { data: friendsData } = useGetFriendsQuery();
	const [renameGroup, { isLoading: isRenaming }] = useRenameGroupMutation();
	const [addMember, { isLoading: isAdding }] = useAddUserToGroupMutation();
	const [removeMember] = useRemoveGroupMemberMutation();
	const [leaveGroup] = useLeaveGroupMutation();

	const [name, setName] = useState("");
	const [newMemberId, setNewMemberId] = useState("");
	const [confirmingLeave, setConfirmingLeave] = useState(false);

	useEffect(() => {
		if (group) setName(group.name);
	}, [group]);

	// Friends who aren't in the group yet (you can only add your friends)
	const addableFriends = useMemo(() => {
		const memberIds = new Set(group?.members.map((m) => m._id));
		return (friendsData?.friends ?? []).filter((friend) => !memberIds.has(friend._id));
	}, [group, friendsData]);

	const run = async (action: () => Promise<unknown>, success?: string) => {
		try {
			await action();
			if (success) toast.success(success);
			return true;
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Something went wrong. Please try again.");
			return false;
		}
	};

	if (isLoading) {
		return (
			<div className="page-loader">
				<Loader />
			</div>
		);
	}

	if (error || !group) {
		return (
			<div className="error-state">
				<div className="error-code">404</div>
				<h1 className="h3">Group not found</h1>
				<p>It may have been deleted, or you&apos;re no longer a member.</p>
				<Link to="/chat" className="btn btn-primary mt-2">
					Back to chats
				</Link>
			</div>
		);
	}

	const isOwner = group.ownerId === currentUser._id;
	const otherMembers = group.members.length - 1;

	const handleRename = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const trimmed = name.trim();
		if (!trimmed || trimmed === group.name) return;
		await run(() => renameGroup({ groupId, name: trimmed }).unwrap(), "Group renamed");
	};

	const handleAdd = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const friend = addableFriends.find((f) => f._id === newMemberId);
		if (!friend) return;
		const added = await run(
			() => addMember({ id: groupId, data: { userId: friend._id } }).unwrap(),
			`Added ${friend.displayName}`
		);
		if (added) setNewMemberId("");
	};

	const handleLeave = async () => {
		setConfirmingLeave(false);
		const left = await run(() => leaveGroup(groupId).unwrap(), `You left ${group.name}`);
		if (left) navigate("/chat");
	};

	return (
		<Container className="friends-page">
			<div className="page-heading d-flex align-items-center gap-3">
				<span className="group-mark group-mark-lg">
					<FaHashtag />
				</span>
				<div className="min-w-0 flex-grow-1">
					<h1 className="text-truncate">{group.name}</h1>
					<p>
						Group · {group.members.length} {group.members.length === 1 ? "member" : "members"}
					</p>
				</div>
				<Button onClick={() => navigate("/chat", { state: { openGroup: group._id } })}>
					<FaCommentDots className="me-2" />
					Open chat
				</Button>
			</div>

			{isOwner && (
				<section className="panel" aria-labelledby="rename-heading">
					<h2 id="rename-heading" className="panel-title">
						Group name
					</h2>
					<Form onSubmit={handleRename} className="add-friend-form">
						<Form.Control
							type="text"
							aria-label="Group name"
							maxLength={50}
							value={name}
							onChange={(e) => setName(e.target.value)}
						/>
						<Button
							type="submit"
							disabled={isRenaming || name.trim() === "" || name.trim() === group.name}>
							Save name
						</Button>
					</Form>
				</section>
			)}

			<section className="panel" aria-labelledby="members-heading">
				<h2 id="members-heading" className="panel-title">
					Members
				</h2>
				<ul className="person-list">
					{group.members.map((member) => {
						const isMe = member._id === currentUser._id;
						return (
							<li key={member._id} className="person-row">
								<Avatar name={member.displayName} src={pictureUrl(member.profilePicture)} size={40} />
								<div className="person-info">
									<Link to={`/u/${encodeURIComponent(member.displayName)}`} className="person-name person-link">
										{member.displayName}
									</Link>
									<span className="person-meta">
										{member._id === group.ownerId && (
											<Badge bg="primary" className="me-1">
												Owner
											</Badge>
										)}
										{isMe && <Badge bg="secondary">You</Badge>}
									</span>
								</div>
								{isOwner && !isMe && (
									<div className="person-actions">
										<Button
											size="sm"
											variant="ghost"
											onClick={() =>
												run(
													() => removeMember({ groupId, userId: member._id }).unwrap(),
													`Removed ${member.displayName} from the group`
												)
											}
											aria-label={`Remove ${member.displayName} from the group`}>
											Remove
										</Button>
									</div>
								)}
							</li>
						);
					})}
				</ul>

				<Form onSubmit={handleAdd} className="add-friend-form mt-3">
					<Form.Select
						aria-label="Friend to add"
						value={newMemberId}
						onChange={(e) => setNewMemberId(e.target.value)}
						disabled={addableFriends.length === 0}>
						<option value="">
							{addableFriends.length === 0 ? "All your friends are already here" : "Add a friend…"}
						</option>
						{addableFriends.map((friend) => (
							<option key={friend._id} value={friend._id}>
								{friend.displayName}
							</option>
						))}
					</Form.Select>
					<Button type="submit" disabled={isAdding || !newMemberId}>
						<FaUserPlus className="me-2" />
						Add
					</Button>
				</Form>
				<p className="form-help">You can add your friends to the group.</p>
			</section>

			<section className="panel" aria-labelledby="leave-heading">
				<h2 id="leave-heading" className="panel-title">
					Leave
				</h2>
				<div className="d-flex align-items-center justify-content-between gap-3 flex-wrap">
					<p className="mb-0 text-muted-soft">
						You&apos;ll stop receiving this group&apos;s messages.
					</p>
					<Button variant="outline-danger" onClick={() => setConfirmingLeave(true)}>
						<FaSignOutAlt className="me-2" />
						Leave group
					</Button>
				</div>
			</section>

			<Modal show={confirmingLeave} onHide={() => setConfirmingLeave(false)} centered>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						Leave {group.name}?
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					{otherMembers === 0
						? "You're the last member, so the group and its messages will be deleted."
						: isOwner
							? "You own this group, so ownership will pass to another member."
							: "You'll need a member to add you back to rejoin."}
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={() => setConfirmingLeave(false)}>
						Cancel
					</Button>
					<Button variant="danger" onClick={handleLeave}>
						Leave group
					</Button>
				</Modal.Footer>
			</Modal>
		</Container>
	);
};

export default GroupDetailsPage;
