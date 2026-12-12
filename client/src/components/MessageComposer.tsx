import type { ChangeEvent, FormEvent } from "react";
import { Button, Spinner } from "react-bootstrap";
import { FaPaperPlane } from "react-icons/fa";

interface MessageComposerProps {
	value: string;
	placeholder: string;
	sending: boolean;
	onChange: (e: ChangeEvent<HTMLInputElement>) => void;
	onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}

const MessageComposer = ({ value, placeholder, sending, onChange, onSubmit }: MessageComposerProps) => (
	<div className="composer">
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
