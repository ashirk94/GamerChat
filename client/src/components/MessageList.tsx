import type { RefObject } from "react";
import { ListGroup } from "react-bootstrap";
import type { ChatMessage, UserInfo } from "../types";

interface MessageListProps {
	displayedMessages: ChatMessage[];
	userInfo: UserInfo;
	messagesEndRef: RefObject<HTMLDivElement>;
}

function formatTimestamp(timestamp: string): string {
	const date = new Date(timestamp);
	return date.toLocaleDateString() === new Date().toLocaleDateString()
		? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
		: date.toLocaleDateString();
}

const MessageList = ({
	displayedMessages,
	userInfo,
	messagesEndRef
}: MessageListProps) => {
	return (
		<div className="main-content">
			<ListGroup id="messages" className="messages">
				{displayedMessages.map((msg, index) => {
					const side = msg.sender === userInfo.displayName ? "user" : "recipient";
					return (
						<ListGroup.Item key={index} className={`message-container ${side}`}>
							<div className={`message ${side}`}>
								<strong>{msg.sender}</strong>: {msg.text}
							</div>
							<span className="timestamp">{formatTimestamp(msg.timestamp)}</span>
						</ListGroup.Item>
					);
				})}
				<div ref={messagesEndRef}></div>
			</ListGroup>
		</div>
	);
};

export default MessageList;
