import type { ErrorRequestHandler, RequestHandler } from "express";

// Handle 404 not found errors
const notFound: RequestHandler = (req, res, next) => {
	const error = new Error(`Not Found - ${req.originalUrl}`);
	res.status(404);
	next(error);
};

interface HttpishError extends Error {
	status?: number;
	statusCode?: number;
	code?: string;
}

function resolveStatus(err: HttpishError, currentStatus: number): number {
	// Status set by our own code before throwing (e.g. res.status(404); throw ...)
	if (currentStatus >= 400) return currentStatus;
	// Errors from libraries that carry a client-error status (e.g. malformed JSON bodies)
	const status = err.status ?? err.statusCode;
	if (status && status >= 400 && status < 500) return status;
	// Malformed ids and rejected uploads are client mistakes, not server failures
	if (err.name === "CastError") return 400;
	if (err.name === "MulterError") return 400;
	return 500;
}

/**
 * General error handling (Express identifies error handlers by their 4 arguments).
 * Client errors (4xx) return their message. Server errors (5xx) are logged and
 * return a generic message, so database or library internals never reach clients.
 * Stack traces are only included when NODE_ENV is "development".
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (err: HttpishError, req, res, next) => {
	const statusCode = resolveStatus(err, res.statusCode);
	const isServerError = statusCode >= 500;
	const showDetails = process.env.NODE_ENV === "development";

	if (isServerError) {
		console.error(`${req.method} ${req.originalUrl} failed:`, err);
	}

	let message = err.message;
	if (err.name === "CastError") message = "Invalid id";
	if (isServerError && !showDetails) message = "Internal Server Error";

	res.status(statusCode).json({
		message,
		...(showDetails ? { stack: err.stack } : {})
	});
};

export { notFound, errorHandler };
