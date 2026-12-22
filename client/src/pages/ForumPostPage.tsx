import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, Container, Form, Modal } from "react-bootstrap";
import { FaArrowLeft, FaTrash } from "react-icons/fa";
import { toast } from "react-toastify";
import Avatar from "../components/Avatar";
import GamerTags from "../components/GamerTags";
import Loader from "../components/Loader";
import { useAppSelector } from "../reduxStore";
import {
	useCreateForumReplyMutation,
	useDeleteForumPostMutation,
	useDeleteForumReplyMutation,
	useGetForumPostQuery
} from "../slices/forumApiSlice";
import { getErrorMessage } from "../utils/errorMessage";
import { categoryLabel } from "../utils/gamerTags";
import { timeAgo } from "../utils/timeAgo";
import type { ProfilePicture, UserSummary } from "../types";

const pictureUrl = (picture?: ProfilePicture | null) =>
	picture ? `data:${picture.contentType};base64,${picture.data}` : null;

type DeleteTarget = { kind: "post" } | { kind: "reply"; replyId: string };

function AuthorLink({ author }: { author: UserSummary }) {
	// Posts by deleted accounts have no id to link to
	return author._id ? (
		<Link to={`/u/${encodeURIComponent(author.displayName)}`} className="person-link">
			{author.displayName}
		</Link>
	) : (
		<span>{author.displayName}</span>
	);
}

const ForumPostPage = () => {
	const { postId = "" } = useParams();
	const navigate = useNavigate();
	const currentUser = useAppSelector((state) => state.auth.userInfo)!;

	const { data, isLoading, error } = useGetForumPostQuery(postId);
	const [createReply, { isLoading: isReplying }] = useCreateForumReplyMutation();
	const [deletePost] = useDeleteForumPostMutation();
	const [deleteReply] = useDeleteForumReplyMutation();

	const [reply, setReply] = useState("");
	const [deleting, setDeleting] = useState<DeleteTarget | null>(null);

	if (isLoading) {
		return (
			<div className="page-loader">
				<Loader />
			</div>
		);
	}

	if (error || !data) {
		return (
			<div className="error-state">
				<div className="error-code">404</div>
				<h1 className="h3">Post not found</h1>
				<p>It may have been deleted.</p>
				<Link to="/forum" className="btn btn-primary mt-2">
					Back to the forum
				</Link>
			</div>
		);
	}

	const { post, replies } = data;

	const submitReply = async (e: FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		try {
			await createReply({ postId, body: reply.trim() }).unwrap();
			setReply("");
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Couldn't post your reply. Please try again.");
		}
	};

	const confirmDelete = async () => {
		if (!deleting) return;
		const target = deleting;
		setDeleting(null);
		try {
			if (target.kind === "post") {
				await deletePost(postId).unwrap();
				toast.success("Post deleted");
				navigate("/forum");
			} else {
				await deleteReply({ postId, replyId: target.replyId }).unwrap();
				toast.success("Reply deleted");
			}
		} catch (err) {
			toast.error(getErrorMessage(err) ?? "Couldn't delete that. Please try again.");
		}
	};

	return (
		<Container className="forum-page thread-page">
			<Link to="/forum" className="back-link">
				<FaArrowLeft className="me-2" size={12} />
				Back to the forum
			</Link>

			<article className="panel thread-post">
				<span className={`category-badge cat-${post.category}`}>{categoryLabel(post.category)}</span>
				<h1 className="thread-heading">{post.title}</h1>
				<GamerTags game={post.game} skillLevel={post.skillLevel} genres={post.genres} showAny />

				<div className="post-author">
					<Avatar name={post.author.displayName} src={pictureUrl(post.author.profilePicture)} size={36} />
					<div>
						<AuthorLink author={post.author} />
						<div className="thread-meta">Posted {timeAgo(post.createdAt)}</div>
					</div>
					{post.author._id === currentUser._id && (
						<Button
							variant="ghost"
							size="sm"
							className="ms-auto"
							onClick={() => setDeleting({ kind: "post" })}>
							<FaTrash className="me-2" size={12} />
							Delete
						</Button>
					)}
				</div>

				<p className="post-body">{post.body}</p>
			</article>

			<section aria-label="Replies">
				<h2 className="panel-title mt-4">
					{replies.length === 1 ? "1 reply" : `${replies.length} replies`}
				</h2>
				<ul className="reply-list">
					{replies.map((r) => (
						<li key={r._id} className="panel reply">
							<div className="post-author">
								<Avatar name={r.author.displayName} src={pictureUrl(r.author.profilePicture)} size={32} />
								<div>
									<AuthorLink author={r.author} />
									<div className="thread-meta">{timeAgo(r.createdAt)}</div>
								</div>
								{r.author._id === currentUser._id && (
									<Button
										variant="ghost"
										size="sm"
										className="ms-auto"
										aria-label="Delete reply"
										onClick={() => setDeleting({ kind: "reply", replyId: r._id })}>
										<FaTrash size={12} />
									</Button>
								)}
							</div>
							<p className="post-body">{r.body}</p>
						</li>
					))}
				</ul>

				<Form onSubmit={submitReply} className="panel reply-form">
					<Form.Group controlId="reply-body">
						<Form.Label className="panel-title">Add a reply</Form.Label>
						<Form.Control
							as="textarea"
							rows={3}
							maxLength={3000}
							placeholder="Write a reply"
							value={reply}
							onChange={(e) => setReply(e.target.value)}
						/>
					</Form.Group>
					<div className="d-flex justify-content-end mt-3">
						<Button type="submit" disabled={isReplying || !reply.trim()}>
							Reply
						</Button>
					</div>
				</Form>
			</section>

			<Modal show={deleting !== null} onHide={() => setDeleting(null)} centered>
				<Modal.Header closeButton>
					<Modal.Title as="h2" className="h5">
						Delete {deleting?.kind === "reply" ? "reply" : "post"}?
					</Modal.Title>
				</Modal.Header>
				<Modal.Body>
					{deleting?.kind === "reply"
						? "This reply will be removed for everyone."
						: "This post and all of its replies will be removed for everyone."}
				</Modal.Body>
				<Modal.Footer>
					<Button variant="link" className="text-muted-soft" onClick={() => setDeleting(null)}>
						Cancel
					</Button>
					<Button variant="danger" onClick={confirmDelete}>
						Delete
					</Button>
				</Modal.Footer>
			</Modal>
		</Container>
	);
};

export default ForumPostPage;
