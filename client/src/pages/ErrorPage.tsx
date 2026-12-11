import { isRouteErrorResponse, useRouteError } from "react-router-dom";

const ErrorPage = () => {
	const error = useRouteError();
	console.error(error);

	const message = isRouteErrorResponse(error)
		? error.statusText
		: error instanceof Error
			? error.message
			: String(error);

	return (
		<div className="error-state">
			<h1>Oops! Something went wrong.</h1>
			<p>{message}</p>
		</div>
	);
};

export default ErrorPage;
