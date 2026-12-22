import type { ChangeEvent, FormEvent } from "react";
import { Button, Spinner } from "react-bootstrap";
import { FaPaperPlane, FaTimes } from "react-icons/fa";

interface MessageComposerProps {
	value: string;
	placeholder: string;
	sending: boolean;
	onChange: (e: ChangeEvent<HTMLInputElement>) => void;
	onSubmit: (e: FormEvent<HTMLFormElement>) => void;
	/** The message being replied to, shown above the input. */
	replyingTo?: { sender: string; text: string } | null;
	onCancelReply?: () => void;
	/** e.g. "alice is typing…" */
	typingText?: string;
}

const MessageComposer = ({
	value,
	placeholder,
	sending,
	onChange,
	onSubmit,
	replyingTo,
	onCancelReply,
	typingText
}: MessageComposerProps) => (
	<div className="composer">
		<div className="typing-indicator" role="status" aria-live="polite">
			{typingText}
		</div>
		{replyingTo && (
			<div className="reply-bar">
				<span className="reply-bar-text">
					Replying to <strong>{replyingTo.sender}</strong>: {replyingTo.text}
				</span>
				<button type="button" className="btn-icon" onClick={onCancelReply} aria-label="Cancel reply">
					<FaTimes size={12} />
				</button>
			</div>
		)}
		<form id="form" onSubmit={onSubmit}>
			<input
				className="composer-input"
				type="text"
				autoComplete="off"
				placeholder={placeholder}
				aria-label="Message"
				value={value}
				onChange={onChange}
			/>
			<Button
				type="submit"
				className="composer-send"
				disabled={sending || value.trim() === ""}
				aria-label="Send">
				{sending ? <Spinner size="sm" aria-hidden="true" /> : <FaPaperPlane />}
				<span className="d-none d-sm-inline">Send</span>
			</Button>
		</form>
	</div>
);

export default MessageComposer;
