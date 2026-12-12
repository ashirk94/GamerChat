import { useState, type FormEvent } from "react";
import { Modal, Form, Button } from "react-bootstrap";
import Avatar from "./Avatar";
import type { UserInfo, UserSummary } from "../types";

interface NewGroupModalProps {
	show: boolean;
	onHide: () => void;
	onSubmit: (groupName: string, groupUsers: UserSummary[]) => void;
	allUsers?: UserSummary[];
	userInfo: UserInfo | null;
}

const NewGroupModal = ({ show, onHide, onSubmit, allUsers = [], userInfo }: NewGroupModalProps) => {
	const [newGroup, setNewGroup] = useState("");
	const [newGroupUsers, setNewGroupUsers] = useState<UserSummary[]>([]);

	const people = allUsers.filter((user) => user.displayName !== userInfo?.displayName);
	const canCreate = newGroup.trim() !== "" && newGroupUsers.length > 0;

	const handleClose = () => {
		setNewGroup("");
		setNewGroupUsers([]);
		onHide();
	};

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (canCreate) {
			onSubmit(newGroup.trim(), newGroupUsers);
			handleClose();
		}
	};

	const toggleUser = (user: UserSummary) => {
		setNewGroupUsers((prevUsers) =>
			prevUsers.some((u) => u._id === user._id)
				? prevUsers.filter((u) => u._id !== user._id)
				: [...prevUsers, user]
		);
	};

	return (
		<Modal show={show} onHide={handleClose} centered>
			<Form onSubmit={handleSubmit}>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						Create a group
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					<Form.Group controlId="formGroupName" className="mb-3">
						<Form.Label>Group name</Form.Label>
						<Form.Control
							type="text"
							placeholder="e.g. Raid Night"
							value={newGroup}
							onChange={(e) => setNewGroup(e.target.value)}
							required
							autoFocus
						/>
					</Form.Group>
					<Form.Label as="div">
						Members <span className="text-muted-soft fw-normal">({newGroupUsers.length} selected)</span>
					</Form.Label>
					<p className="form-help mt-0 mb-2">You can add your friends.</p>
					<div className="user-pick-list">
						{people.length === 0 && (
							<div className="p-3 text-muted-soft">Add some friends first to create a group.</div>
						)}
						{people.map((user) => {
							const selected = newGroupUsers.some((u) => u._id === user._id);
							return (
								<label key={user._id} className={`user-pick ${selected ? "selected" : ""}`}>
									<Avatar name={user.displayName} size={32} />
									<span className="fw-semibold">{user.displayName}</span>
									<Form.Check.Input
										type="checkbox"
										checked={selected}
										onChange={() => toggleUser(user)}
										aria-label={`Add ${user.displayName}`}
									/>
								</label>
							);
						})}
					</div>
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={handleClose}>
						Cancel
					</Button>
					<Button type="submit" disabled={!canCreate}>
						Create group
					</Button>
				</Modal.Footer>
			</Form>
		</Modal>
	);
};

export default NewGroupModal;
