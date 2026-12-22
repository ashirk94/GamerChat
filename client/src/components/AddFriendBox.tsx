import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button, Form, Spinner } from "react-bootstrap";
import { FaUserPlus } from "react-icons/fa";
import Avatar from "./Avatar";
import { useSearchUsersQuery } from "../slices/usersApiSlice";
import type { ProfilePicture } from "../types";

export type ConnectionStatus = "friend" | "incoming" | "outgoing";

interface AddFriendBoxProps {
	/** Who you're already connected to, by display name. */
	connections: Record<string, ConnectionStatus>;
	/** Sends a request to a friend code, username, or display name. Resolves true on success. */
	onSubmit: (identifier: string) => Promise<boolean>;
	isSending: boolean;
	error: string | null;
	onChange: () => void;
}

const STATUS_LABEL: Record<ConnectionStatus, string> = {
	friend: "Friends",
	incoming: "Wants to be your friend",
	outgoing: "Request sent"
};

const pictureUrl = (picture?: ProfilePicture | null) =>
	picture ? `data:${picture.contentType};base64,${picture.data}` : null;

/**
 * "Add a friend": type a username or name and matching profiles pop up as you
 * type; or paste a friend code and press Enter.
 */
function AddFriendBox({ connections, onSubmit, isSending, error, onChange }: AddFriendBoxProps) {
	const listId = useId();
	const wrapperRef = useRef<HTMLDivElement>(null);
	const [value, setValue] = useState("");
	const [debounced, setDebounced] = useState("");
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value.trim()), 200);
		return () => clearTimeout(timer);
	}, [value]);

	const query = debounced.replace(/^@/, "");
	const { data: results = [], isFetching } = useSearchUsersQuery(query, { skip: query === "" });
	const showResults = open && value.trim() !== "" && query !== "";

	// Close when clicking elsewhere
	useEffect(() => {
		const onClick = (e: MouseEvent) => {
			if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("mousedown", onClick);
		return () => document.removeEventListener("mousedown", onClick);
	}, []);

	const send = async (identifier: string) => {
		const ok = await onSubmit(identifier);
		if (ok) {
			setValue("");
			setDebounced("");
			setOpen(false);
			setActive(-1);
		}
	};

	const choose = (index: number) => {
		const result = results[index];
		if (!result || connections[result.displayName]) return;
		void send(result.username ?? result.displayName);
	};

	const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		if (showResults && active >= 0) return choose(active);
		const text = value.trim();
		if (text) void send(text);
	};

	const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "ArrowDown" && results.length > 0) {
			e.preventDefault();
			setOpen(true);
			setActive((i) => (i + 1) % results.length);
		} else if (e.key === "ArrowUp" && results.length > 0) {
			e.preventDefault();
			setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
		} else if (e.key === "Escape") {
			setOpen(false);
			setActive(-1);
		}
	};

	return (
		<>
			<Form onSubmit={handleSubmit} className="add-friend-form" noValidate>
				<div className="typeahead" ref={wrapperRef}>
					<Form.Control
						type="text"
						role="combobox"
						aria-label="Username, display name, or friend code"
						aria-expanded={showResults}
						aria-controls={listId}
						aria-autocomplete="list"
						aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
						placeholder="Search by username, or enter a friend code"
						autoComplete="off"
						value={value}
						isInvalid={Boolean(error)}
						onChange={(e) => {
							setValue(e.target.value);
							setOpen(true);
							setActive(-1);
							onChange();
						}}
						onFocus={() => setOpen(true)}
						onKeyDown={handleKeyDown}
					/>
					{showResults && (
						<ul id={listId} role="listbox" aria-label="Matching people" className="typeahead-list">
							{results.map((user, index) => {
								const status = connections[user.displayName];
								return (
									<li
										key={user._id}
										id={`${listId}-${index}`}
										role="option"
										aria-selected={index === active}
										aria-disabled={Boolean(status)}
										className={`typeahead-option${index === active ? " active" : ""}${status ? " disabled" : ""}`}
										onMouseEnter={() => setActive(index)}
										onMouseDown={(e) => e.preventDefault()}
										onClick={() => choose(index)}>
										<Avatar name={user.displayName} src={pictureUrl(user.profilePicture)} size={32} />
										<span className="typeahead-name">
											<strong>{user.displayName}</strong>
											{user.username && <span className="typeahead-handle">@{user.username}</span>}
										</span>
										<span className="typeahead-status">{status ? STATUS_LABEL[status] : "Add"}</span>
									</li>
								);
							})}
							{results.length === 0 && !isFetching && (
								<li className="typeahead-empty" role="option" aria-selected="false" aria-disabled="true">
									No one found. Got a friend code? Enter it and press Send.
								</li>
							)}
						</ul>
					)}
				</div>
				<Button type="submit" disabled={isSending || value.trim() === ""}>
					{isSending ? <Spinner size="sm" className="me-2" aria-hidden="true" /> : <FaUserPlus className="me-2" />}
					Send request
				</Button>
			</Form>
			{error && (
				<div className="add-friend-error" role="alert">
					{error}
				</div>
			)}
		</>
	);
}

export default AddFriendBox;
