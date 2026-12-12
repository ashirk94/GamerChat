import { Link, isRouteErrorResponse, useRouteError } from "react-router-dom";

const ErrorPage = () => {
	const error = useRouteError();
	console.error(error);

	const isNotFound = isRouteErrorResponse(error) && error.status === 404;
	const message = isRouteErrorResponse(error)
		? error.statusText
		: error instanceof Error
			? error.message
			: String(error);

	return (
		<div className="app-shell" data-bs-theme="dark">
			<div className="error-state">
				<div className="error-code">{isNotFound ? "404" : "Oops"}</div>
				<h1 className="h3">{isNotFound ? "Page not found" : "Something went wrong"}</h1>
				<p>{isNotFound ? "That page doesn't exist." : message}</p>
				<Link to="/" className="btn btn-primary mt-2">
					Back to home
				</Link>
			</div>
		</div>
	);
};

export default ErrorPage;
