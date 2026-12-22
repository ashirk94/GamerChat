/** "just now", "5m ago", "3h ago", "2d ago", then a short date. */
export function timeAgo(date?: string, now = Date.now()): string {
	if (!date) return "";
	const seconds = Math.max(0, Math.round((now - new Date(date).getTime()) / 1000));
	if (seconds < 60) return "just now";
	const minutes = Math.floor(seconds / 60);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.floor(hours / 24);
	if (days < 30) return `${days}d ago`;
	return new Date(date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}
