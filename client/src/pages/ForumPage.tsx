import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Container, Form } from "react-bootstrap";
import { FaPlus, FaRegComments, FaSearch, FaUsers } from "react-icons/fa";
import Avatar from "../components/Avatar";
import GamerTags from "../components/GamerTags";
import Loader from "../components/Loader";
import NewPostModal from "../components/NewPostModal";
import { useGetForumPlayersQuery, useGetForumPostsQuery } from "../slices/forumApiSlice";
import { CATEGORIES, categoryLabel, GENRES, SKILL_LEVELS, skillClass } from "../utils/gamerTags";
import { timeAgo } from "../utils/timeAgo";
import type { ForumCategory, ForumPlayer, ProfilePicture } from "../types";

const pictureUrl = (picture?: ProfilePicture | null) =>
	picture ? `data:${picture.contentType};base64,${picture.data}` : null;

type Tab = "threads" | "players";

/** Returns `value` once it has stopped changing for `delay` ms, so typing doesn't query on every key. */
function useDebounced<T>(value: T, delay = 300): T {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delay);
		return () => clearTimeout(timer);
	}, [value, delay]);
	return debounced;
}

const ForumPage = () => {
	const navigate = useNavigate();
	const [tab, setTab] = useState<Tab>("threads");
	const [category, setCategory] = useState<ForumCategory | "">("");
	const [skill, setSkill] = useState("");
	const [genre, setGenre] = useState("");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [composing, setComposing] = useState(false);
	const q = useDebounced(search.trim());

	const posts = useGetForumPostsQuery({ category, skill, genre, q, page }, { skip: tab !== "threads" });
	const players = useGetForumPlayersQuery({ skill, genre, q }, { skip: tab !== "players" });

	// Any filter change goes back to the first page
	const changeFilter = (update: () => void) => {
		update();
		setPage(1);
	};

	const filtersActive = Boolean(category || skill || genre || search);
	const clearFilters = () => {
		setCategory("");
		setSkill("");
		setGenre("");
		setSearch("");
		setPage(1);
	};

	const active = tab === "threads" ? posts : players;

	// Players are grouped under their skill level
	const playersBySkill = SKILL_LEVELS.map((level) => ({
		level,
		people: (players.data ?? []).filter((p) => p.skillLevel === level)
	}));
	const unsorted = (players.data ?? []).filter((p) => !p.skillLevel);

	return (
		<Container className="forum-page">
			<div className="page-heading d-flex flex-wrap align-items-start justify-content-between gap-3">
				<div>
					<h1>Forum</h1>
					<p>Find people to play with, talk about games, or chat about anything.</p>
				</div>
				<Button onClick={() => setComposing(true)}>
					<FaPlus className="me-2" size={12} />
					New post
				</Button>
			</div>

			<div className="forum-tabs" role="tablist" aria-label="Forum sections">
				<button
					role="tab"
					type="button"
					aria-selected={tab === "threads"}
					className={tab === "threads" ? "active" : ""}
					onClick={() => setTab("threads")}>
					<FaRegComments aria-hidden="true" /> Threads
				</button>
				<button
					role="tab"
					type="button"
					aria-selected={tab === "players"}
					className={tab === "players" ? "active" : ""}
					onClick={() => setTab("players")}>
					<FaUsers aria-hidden="true" /> Players
				</button>
			</div>

			<section className="panel forum-filters" aria-label="Filters">
				{tab === "threads" && (
					<div className="chip-picker mb-3" role="group" aria-label="Category">
						<button
							type="button"
							className={`chip${category === "" ? " active" : ""}`}
							aria-pressed={category === ""}
							onClick={() => changeFilter(() => setCategory(""))}>
							All
						</button>
						{CATEGORIES.map((c) => (
							<button
								key={c.value}
								type="button"
								className={`chip${category === c.value ? " active" : ""}`}
								aria-pressed={category === c.value}
								onClick={() => changeFilter(() => setCategory(c.value))}>
								{c.label}
							</button>
						))}
					</div>
				)}
				<div className="filter-row">
					<div className="search-box">
						<FaSearch aria-hidden="true" />
						<Form.Control
							type="search"
							aria-label={tab === "threads" ? "Search posts" : "Search players"}
							placeholder={tab === "threads" ? "Search titles and games" : "Search players"}
							value={search}
							onChange={(e) => changeFilter(() => setSearch(e.target.value))}
						/>
					</div>
					<Form.Select
						aria-label="Skill level"
						value={skill}
						onChange={(e) => changeFilter(() => setSkill(e.target.value))}>
						<option value="">Any skill level</option>
						{SKILL_LEVELS.map((level) => (
							<option key={level} value={level}>
								{level}
							</option>
						))}
					</Form.Select>
					<Form.Select
						aria-label="Type of game"
						value={genre}
						onChange={(e) => changeFilter(() => setGenre(e.target.value))}>
						<option value="">All types of games</option>
						{GENRES.map((g) => (
							<option key={g} value={g}>
								{g}
							</option>
						))}
					</Form.Select>
					{filtersActive && (
						<Button variant="link" className="text-muted-soft" onClick={clearFilters}>
							Clear
						</Button>
					)}
				</div>
			</section>

			{active.error && <Alert variant="danger">Couldn&apos;t load the forum. Please refresh the page.</Alert>}

			{active.isLoading && (
				<div className="page-loader">
					<Loader />
				</div>
			)}

			{tab === "threads" && posts.data && (
				<section aria-label="Threads">
					{posts.data.posts.length === 0 ? (
						<div className="panel panel-empty">
							<p>{filtersActive ? "No posts match these filters." : "No posts yet. Start the first one!"}</p>
						</div>
					) : (
						<ul className="thread-list">
							{posts.data.posts.map((post) => (
								<li key={post._id}>
									<Link to={`/forum/${post._id}`} className="thread-row">
										<Avatar
											name={post.author.displayName}
											src={pictureUrl(post.author.profilePicture)}
											size={40}
										/>
										<div className="thread-main">
											<div className="thread-title">
												<span className={`category-badge cat-${post.category}`}>
													{categoryLabel(post.category)}
												</span>
												{post.title}
											</div>
											<GamerTags
												game={post.game}
												skillLevel={post.skillLevel}
												genres={post.genres}
											/>
											<div className="thread-meta">
												{post.author.displayName} · active {timeAgo(post.lastActivityAt)}
											</div>
										</div>
										<div className="thread-replies" aria-label={`${post.replyCount} replies`}>
											<strong>{post.replyCount}</strong>
											<span>{post.replyCount === 1 ? "reply" : "replies"}</span>
										</div>
									</Link>
								</li>
							))}
						</ul>
					)}
					{posts.data.pages > 1 && (
						<nav className="forum-pager" aria-label="Pages">
							<Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
								Previous
							</Button>
							<span>
								Page {posts.data.page} of {posts.data.pages}
							</span>
							<Button
								variant="ghost"
								size="sm"
								disabled={page >= posts.data.pages}
								onClick={() => setPage(page + 1)}>
								Next
							</Button>
						</nav>
					)}
				</section>
			)}

			{tab === "players" && players.data && (
				<section aria-label="Players">
					{players.data.length === 0 ? (
						<div className="panel panel-empty">
							<p>
								{filtersActive
									? "No players match these filters."
									: "Nobody has set a skill level yet. Add yours on your profile."}
							</p>
						</div>
					) : (
						<>
							{playersBySkill
								.filter((group) => group.people.length > 0)
								.map((group) => (
									<PlayerGroup key={group.level} title={group.level} level={group.level} people={group.people} />
								))}
							{unsorted.length > 0 && <PlayerGroup title="No skill level set" people={unsorted} />}
						</>
					)}
				</section>
			)}

			<NewPostModal
				show={composing}
				onClose={() => setComposing(false)}
				onCreated={(id) => {
					setComposing(false);
					navigate(`/forum/${id}`);
				}}
			/>
		</Container>
	);
};

function PlayerGroup({ title, level, people }: { title: string; level?: string; people: ForumPlayer[] }) {
	return (
		<div className="panel player-group">
			<h2 className="panel-title">
				<span className={level ? `skill-dot ${skillClass(level)}` : "skill-dot"} aria-hidden="true" />
				{title} <span className="count">{people.length}</span>
			</h2>
			<ul className="player-grid">
				{people.map((player) => (
					<li key={player._id}>
						<Link to={`/u/${encodeURIComponent(player.displayName)}`} className="friend-card player-card">
							<Avatar name={player.displayName} src={pictureUrl(player.profilePicture)} size={44} />
							<div className="person-info">
								<span className="person-name">{player.displayName}</span>
								<GamerTags genres={player.genres} />
							</div>
						</Link>
					</li>
				))}
			</ul>
		</div>
	);
}

export default ForumPage;
