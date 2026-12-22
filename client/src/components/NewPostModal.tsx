import { useState, type FormEvent } from "react";
import { Button, Form, Modal } from "react-bootstrap";
import { toast } from "react-toastify";
import { useCreateForumPostMutation } from "../slices/forumApiSlice";
import { getErrorMessage } from "../utils/errorMessage";
import { CATEGORIES, GENRES, MAX_GENRES, SKILL_LEVELS } from "../utils/gamerTags";
import type { ForumCategory } from "../types";

interface NewPostModalProps {
	show: boolean;
	onClose: () => void;
	onCreated: (postId: string) => void;
	defaultCategory?: ForumCategory;
}

function NewPostModal({ show, onClose, onCreated, defaultCategory = "looking-for-group" }: NewPostModalProps) {
	const [createPost, { isLoading }] = useCreateForumPostMutation();
	const [category, setCategory] = useState<ForumCategory>(defaultCategory);
	const [title, setTitle] = useState("");
	const [body, setBody] = useState("");
	const [game, setGame] = useState("");
	const [skillLevel, setSkillLevel] = useState("Any");
	const [genres, setGenres] = useState<string[]>([]);

	const toggleGenre = (genre: string) =>
		setGenres((current) =>
			current.includes(genre) ? current.filter((g) => g !== genre) : [...current, genre].slice(0, MAX_GENRES)
		);

	const submit = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		try {
			const { _id } = await createPost({
				title: title.trim(),
				body: body.trim(),
				category,
				game: game.trim() || undefined,
				genres,
				skillLevel
			}).unwrap();
			toast.success("Post published");
			setTitle("");
			setBody("");
			setGame("");
			setGenres([]);
			setSkillLevel("Any");
			onCreated(_id);
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Couldn't publish your post. Please try again.");
		}
	};

	return (
		<Modal show={show} onHide={onClose} centered size="lg">
			<Form onSubmit={submit}>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						New post
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					<Form.Group controlId="post-category" className="mb-3">
						<Form.Label>Category</Form.Label>
						<Form.Select value={category} onChange={(e) => setCategory(e.target.value as ForumCategory)}>
							{CATEGORIES.map((c) => (
								<option key={c.value} value={c.value}>
									{c.label}: {c.description}
								</option>
							))}
						</Form.Select>
					</Form.Group>

					<Form.Group controlId="post-title" className="mb-3">
						<Form.Label>Title</Form.Label>
						<Form.Control
							type="text"
							maxLength={120}
							required
							placeholder="What do you want to talk about?"
							value={title}
							onChange={(e) => setTitle(e.target.value)}
						/>
					</Form.Group>

					<Form.Group controlId="post-body" className="mb-3">
						<Form.Label>Details</Form.Label>
						<Form.Control
							as="textarea"
							rows={5}
							maxLength={5000}
							required
							placeholder="Tell people more: when you play, what you're looking for, and so on"
							value={body}
							onChange={(e) => setBody(e.target.value)}
						/>
					</Form.Group>

					<div className="row g-3 mb-3">
						<Form.Group controlId="post-game" className="col-md-6">
							<Form.Label>Game (optional)</Form.Label>
							<Form.Control
								type="text"
								maxLength={60}
								placeholder="e.g. Valorant"
								value={game}
								onChange={(e) => setGame(e.target.value)}
							/>
						</Form.Group>
						<Form.Group controlId="post-skill" className="col-md-6">
							<Form.Label>Skill level</Form.Label>
							<Form.Select value={skillLevel} onChange={(e) => setSkillLevel(e.target.value)}>
								<option value="Any">Any skill level</option>
								{SKILL_LEVELS.map((level) => (
									<option key={level} value={level}>
										{level}
									</option>
								))}
							</Form.Select>
						</Form.Group>
					</div>

					<fieldset>
						<legend className="form-label fs-6">Types of games</legend>
						<div className="chip-picker">
							{GENRES.map((genre) => (
								<button
									key={genre}
									type="button"
									className={`chip${genres.includes(genre) ? " active" : ""}`}
									aria-pressed={genres.includes(genre)}
									onClick={() => toggleGenre(genre)}>
									{genre}
								</button>
							))}
						</div>
					</fieldset>
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={onClose}>
						Cancel
					</Button>
					<Button type="submit" disabled={isLoading || !title.trim() || !body.trim()}>
						Publish
					</Button>
				</Modal.Footer>
			</Form>
		</Modal>
	);
}

export default NewPostModal;
