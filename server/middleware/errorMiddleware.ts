import type { ErrorRequestHandler, RequestHandler } from "express";

// Handle 404 not found errors
const notFound: RequestHandler = (req, res, next) => {
	const error = new Error(`Not Found - ${req.originalUrl}`);
	res.status(404);
	next(error);
};

// General error handling (Express identifies error handlers by their 4-argument signature)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const errorHandler: ErrorRequestHandler = (err: Error, req, res, next) => {
	const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
	res.status(statusCode);
	res.json({
		message: err.message,
		stack: process.env.NODE_ENV === "production" ? null : err.stack
	});
};

export { notFound, errorHandler };
