import { Fragment, type RefObject } from "react";
import type { ChatMessage, UserInfo } from "../types";

interface MessageListProps {
	displayedMessages: ChatMessage[];
	userInfo: UserInfo;
	messagesEndRef: RefObject<HTMLDivElement>;
	/** Show each sender's name above their messages (used in group chats). */
	showSenders?: boolean;
}

// Messages from the same sender within this window are grouped visually
const GROUPING_WINDOW_MS = 5 * 60 * 1000;

function dayLabel(date: Date): string {
	const today = new Date();
	const yesterday = new Date();
	yesterday.setDate(today.getDate() - 1);
	if (date.toDateString() === today.toDateString()) return "Today";
	if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
	return date.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
}

function timeLabel(date: Date): string {
	return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const MessageList = ({
	displayedMessages,
	userInfo,
	messagesEndRef,
	showSenders = false
}: MessageListProps) => {
	return (
		<div className="message-scroll">
			<ul id="messages" className="message-list">
				{displayedMessages.map((msg, index) => {
					const date = new Date(msg.timestamp);
					const previous = displayedMessages[index - 1];
					const previousDate = previous ? new Date(previous.timestamp) : null;
					const newDay = !previousDate || previousDate.toDateString() !== date.toDateString();
					const isOwn = msg.sender === userInfo.displayName;
					const isContinuation =
						!newDay &&
						previous?.sender === msg.sender &&
						date.getTime() - previousDate!.getTime() < GROUPING_WINDOW_MS;

					return (
						<Fragment key={msg._id ?? index}>
							{newDay && (
								<li className="day-divider" role="separator">
									{dayLabel(date)}
								</li>
							)}
							<li
								className={`message-row ${isOwn ? "is-own" : ""} ${
									isContinuation ? "is-continuation" : ""
								}`}>
								{showSenders && !isOwn && !isContinuation && (
									<span className="message-sender">{msg.sender}</span>
								)}
								<div className={`message ${isOwn ? "message--own" : "message--other"}`}>
									<span className="message-text">{msg.text}</span>
									<time className="message-time" dateTime={msg.timestamp}>
										{timeLabel(date)}
									</time>
								</div>
							</li>
						</Fragment>
					);
				})}
			</ul>
			<div ref={messagesEndRef} />
		</div>
	);
};

export default MessageList;
