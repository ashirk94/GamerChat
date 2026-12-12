// A round user avatar: the profile picture when there is one, otherwise the
// user's initial on a color derived from their name (stable for each user).

const PALETTE = [
	"#f97316", // orange
	"#e11d48", // rose
	"#8b5cf6", // violet
	"#0ea5e9", // sky
	"#10b981", // emerald
	"#f59e0b", // amber
	"#6366f1", // indigo
	"#ec4899" // pink
];

function colorFor(name: string): string {
	let hash = 0;
	for (const char of name) {
		hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	}
	return PALETTE[hash % PALETTE.length];
}

interface AvatarProps {
	name: string;
	src?: string | null;
	size?: number;
	className?: string;
}

function Avatar({ name, src, size = 36, className = "" }: AvatarProps) {
	const initial = name.trim().charAt(0).toUpperCase() || "?";
	return (
		<span
			className={`avatar ${className}`}
			style={{
				width: size,
				height: size,
				fontSize: Math.round(size * 0.42),
				background: src ? undefined : colorFor(name)
			}}
			aria-hidden="true">
			{src ? <img src={src} alt="" /> : initial}
		</span>
	);
}

export default Avatar;
