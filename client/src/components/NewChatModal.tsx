import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Modal, Form, Button } from "react-bootstrap";
import Avatar from "./Avatar";
import type { UserInfo, UserSummary } from "../types";

interface NewChatModalProps {
	show: boolean;
	onHide: () => void;
	onSubmit: (recipient: string) => void;
	allUsers?: UserSummary[];
	userInfo: UserInfo | null;
}

const NewChatModal = ({ show, onHide, onSubmit, allUsers = [], userInfo }: NewChatModalProps) => {
	const [search, setSearch] = useState("");

	// Everyone except yourself, filtered by the search box
	const people = useMemo(
		() =>
			allUsers
				.filter((user) => user.displayName !== userInfo?.displayName)
				.filter((user) => user.displayName.toLowerCase().includes(search.trim().toLowerCase())),
		[allUsers, userInfo, search]
	);

	const handleClose = () => {
		setSearch("");
		onHide();
	};

	const startChat = (displayName: string) => {
		onSubmit(displayName);
		handleClose();
	};

	return (
		<Modal show={show} onHide={handleClose} centered>
			<Modal.Header closeButton>
				<Modal.Title as="h2" className="h5">
					Start a new chat
				</Modal.Title>
			</Modal.Header>
			<Modal.Body>
				<p className="form-help mt-0 mb-3">You can message your friends.</p>
				<Form.Control
					type="search"
					placeholder="Search friends"
					aria-label="Search friends"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					className="mb-3"
					autoFocus
				/>
				<div className="user-pick-list" role="list">
					{people.length === 0 && (
						<div className="p-3 text-muted-soft">
							{allUsers.length === 0 ? (
								<>
									You don&apos;t have any friends yet.{" "}
									<Link to="/friends" onClick={handleClose}>
										Add friends
									</Link>{" "}
									to start chatting.
								</>
							) : (
								"No friends match your search."
							)}
						</div>
					)}
					{people.map((user) => (
						<button
							key={user._id}
							type="button"
							role="listitem"
							className="user-pick"
							onClick={() => startChat(user.displayName)}>
							<Avatar name={user.displayName} size={32} />
							<span className="fw-semibold">{user.displayName}</span>
						</button>
					))}
				</div>
			</Modal.Body>
			<Modal.Footer>
				<Button variant="link" className="text-muted-soft" onClick={handleClose}>
					Cancel
				</Button>
			</Modal.Footer>
		</Modal>
	);
};

export default NewChatModal;
