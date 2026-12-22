import { Link } from "react-router-dom";
import { Dropdown } from "react-bootstrap";
import {
	FaArrowLeft,
	FaEllipsisV,
	FaEraser,
	FaHashtag,
	FaInfoCircle,
	FaTrashAlt,
	FaUser
} from "react-icons/fa";
import Avatar from "./Avatar";
import type { ChatType, RecipientInfo } from "../types";

interface ChatHeaderProps {
	recipientInfo: RecipientInfo | null;
	chatType: ChatType;
	/** The other user's display name (direct chats) or the group id (group chats). */
	conversationId: string;
	onBack: () => void;
	onClearChat: () => void;
	onDeleteChat: () => void;
	/** For direct chats: whether the other person is online. */
	online?: boolean;
}

const ChatHeader = ({
	recipientInfo,
	chatType,
	conversationId,
	onBack,
	onClearChat,
	onDeleteChat,
	online
}: ChatHeaderProps) => {
	const name = recipientInfo?.displayName ?? "";
	const isGroup = chatType === "group";
	const detailsPath = isGroup
		? `/groups/${conversationId}`
		: `/u/${encodeURIComponent(conversationId)}`;

	return (
		<div className="chat-header">
			<button
				type="button"
				className="btn-icon back-button"
				onClick={onBack}
				aria-label="Back to conversations">
				<FaArrowLeft />
			</button>

			{isGroup ? (
				<span className="group-mark">
					<FaHashtag />
				</span>
			) : (
				<Avatar name={name || "?"} src={recipientInfo?.profilePicture} size={40} online={online} />
			)}

			<div className="min-w-0 flex-grow-1">
				<h2 className="chat-title text-truncate">
					<Link to={detailsPath} className="chat-title-link">
						{name}
					</Link>
				</h2>
				<div className="chat-subtitle">{isGroup ? "Group chat" : online ? "Online" : "Direct message"}</div>
			</div>

			<Dropdown align="end">
				<Dropdown.Toggle as="button" className="btn-icon" aria-label="Chat options">
					<FaEllipsisV />
				</Dropdown.Toggle>
				<Dropdown.Menu>
					<Dropdown.Item as={Link} to={detailsPath}>
						{isGroup ? <FaInfoCircle className="me-2" /> : <FaUser className="me-2" />}
						{isGroup ? "Group details" : "View profile"}
					</Dropdown.Item>
					<Dropdown.Divider />
					<Dropdown.Item as="button" onClick={onClearChat}>
						<FaEraser className="me-2" />
						Clear messages
					</Dropdown.Item>
					<Dropdown.Item as="button" className="text-danger" onClick={onDeleteChat}>
						<FaTrashAlt className="me-2" />
						Delete chat
					</Dropdown.Item>
				</Dropdown.Menu>
			</Dropdown>
		</div>
	);
};

export default ChatHeader;
