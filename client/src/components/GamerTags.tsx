import { skillClass } from "../utils/gamerTags";

interface GamerTagsProps {
	skillLevel?: string | null;
	genres?: string[];
	game?: string;
	/** Show "Any skill level" for posts open to everyone. */
	showAny?: boolean;
}

/** Small badges for a skill level, a game, and the kinds of games someone plays. */
function GamerTags({ skillLevel, genres = [], game, showAny = false }: GamerTagsProps) {
	const hasSkill = skillLevel && skillLevel !== "Any";
	if (!hasSkill && !(showAny && skillLevel === "Any") && genres.length === 0 && !game) return null;

	return (
		<span className="gamer-tags">
			{game && <span className="gamer-tag tag-game">{game}</span>}
			{hasSkill && <span className={`gamer-tag ${skillClass(skillLevel)}`}>{skillLevel}</span>}
			{showAny && skillLevel === "Any" && <span className="gamer-tag tag-any">Any skill level</span>}
			{genres.map((genre) => (
				<span key={genre} className="gamer-tag tag-genre">
					{genre}
				</span>
			))}
		</span>
	);
}

export default GamerTags;
