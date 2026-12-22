import { Fragment, useState, type RefObject } from "react";
import { FaRegSmile, FaReply } from "react-icons/fa";
import { REACTION_EMOJI, summarizeReactions } from "../utils/reactions";
import type { ChatMessage, UserInfo } from "../types";

interface MessageListProps {
	displayedMessages: ChatMessage[];
	userInfo: UserInfo;
	messagesEndRef: RefObject<HTMLDivElement>;
	/** Show each sender's name above their messages (used in group chats). */
	showSenders?: boolean;
	/** Toggle your reaction on a message. */
	onReact?: (message: ChatMessage, emoji: string) => void;
	/** Start a reply to a message. */
	onReply?: (message: ChatMessage) => void;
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
	showSenders = false,
	onReact,
	onReply
}: MessageListProps) => {
	const [pickerFor, setPickerFor] = useState<string | null>(null);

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
								<div className="message-wrap">
									<div className={`message ${isOwn ? "message--own" : "message--other"}`}>
										{msg.replyPreview && (
											<blockquote className="message-quote">
												<strong>{msg.replyPreview.sender}</strong>
												<span>{msg.replyPreview.text}</span>
											</blockquote>
										)}
										<span className="message-text">{msg.text}</span>
										<time className="message-time" dateTime={msg.timestamp}>
											{timeLabel(date)}
										</time>
									</div>

									{msg._id && (onReact || onReply) && (
										<div className={`message-actions${pickerFor === msg._id ? " open" : ""}`}>
											{onReact && (
												<button
													type="button"
													className="btn-icon"
													aria-label="Add reaction"
													aria-expanded={pickerFor === msg._id}
													onClick={() => setPickerFor(pickerFor === msg._id ? null : msg._id!)}>
													<FaRegSmile size={13} />
												</button>
											)}
											{onReply && (
												<button
													type="button"
													className="btn-icon"
													aria-label="Reply"
													onClick={() => onReply(msg)}>
													<FaReply size={12} />
												</button>
											)}
											{onReact && pickerFor === msg._id && (
												<div className="emoji-picker" role="menu" aria-label="Reactions">
													{REACTION_EMOJI.map((emoji) => (
														<button
															key={emoji}
															type="button"
															role="menuitem"
															aria-label={`React with ${emoji}`}
															onClick={() => {
																setPickerFor(null);
																onReact(msg, emoji);
															}}>
															{emoji}
														</button>
													))}
												</div>
											)}
										</div>
									)}

									{summarizeReactions(msg.reactions, userInfo._id).length > 0 && (
										<div className="reaction-row">
											{summarizeReactions(msg.reactions, userInfo._id).map(({ emoji, count, mine }) => (
												<button
													key={emoji}
													type="button"
													className={`reaction${mine ? " mine" : ""}`}
													aria-pressed={mine}
													aria-label={`${emoji} ${count}${mine ? ", you reacted" : ""}`}
													disabled={!onReact}
													onClick={() => onReact?.(msg, emoji)}>
													<span aria-hidden="true">{emoji}</span> {count}
												</button>
											))}
										</div>
									)}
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
