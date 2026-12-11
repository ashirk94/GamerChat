// Extracts a human-readable message from an RTK Query / fetch error,
// mirroring the original `error?.data?.message || error.error` pattern.
export function getErrorMessage(error: unknown): string | undefined {
	if (typeof error !== "object" || error === null) return undefined;
	const err = error as { data?: { message?: string }; error?: string };
	return err.data?.message || err.error;
}
