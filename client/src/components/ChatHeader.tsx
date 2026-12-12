import { Dropdown } from "react-bootstrap";
import { FaArrowLeft, FaEllipsisV, FaEraser, FaHashtag, FaTrashAlt } from "react-icons/fa";
import Avatar from "./Avatar";
import type { ChatType, RecipientInfo } from "../types";

interface ChatHeaderProps {
	recipientInfo: RecipientInfo | null;
	chatType: ChatType;
	onBack: () => void;
	onClearChat: () => void;
	onDeleteChat: () => void;
}

const ChatHeader = ({ recipientInfo, chatType, onBack, onClearChat, onDeleteChat }: ChatHeaderProps) => {
	const name = recipientInfo?.displayName ?? "";
	const isGroup = chatType === "group";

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
				<Avatar name={name || "?"} src={recipientInfo?.profilePicture} size={40} />
			)}

			<div className="min-w-0 flex-grow-1">
				<h2 className="chat-title text-truncate">{name}</h2>
				<div className="chat-subtitle">{isGroup ? "Group chat" : "Direct message"}</div>
			</div>

			<Dropdown align="end">
				<Dropdown.Toggle as="button" className="btn-icon" aria-label="Chat options">
					<FaEllipsisV />
				</Dropdown.Toggle>
				<Dropdown.Menu>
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
