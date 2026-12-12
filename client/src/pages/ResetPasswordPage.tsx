import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Alert, Button, Form, Spinner } from "react-bootstrap";
import { toast } from "react-toastify";
import FormContainer from "../components/FormContainer";
import { useAppDispatch } from "../reduxStore";
import { apiSlice } from "../slices/apiSlice";
import { logout } from "../slices/authSlice";
import { useResetPasswordMutation } from "../slices/usersApiSlice";
import { getErrorMessage } from "../utils/errorMessage";

export const MIN_PASSWORD_LENGTH = 8;

function ResetPasswordPage() {
	const { token = "" } = useParams();
	const navigate = useNavigate();
	const dispatch = useAppDispatch();
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [formError, setFormError] = useState<string | null>(null);
	const [linkError, setLinkError] = useState<string | null>(null);
	const [resetPassword, { isLoading }] = useResetPasswordMutation();

	const submitHandler = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (password.length < MIN_PASSWORD_LENGTH) {
			setFormError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
			return;
		}
		if (password !== confirmPassword) {
			setFormError("Passwords do not match.");
			return;
		}

		try {
			await resetPassword({ token, password }).unwrap();
			// Every existing session was signed out by the reset, including this one
			dispatch(logout());
			dispatch(apiSlice.util.resetApiState());
			toast.success("Password reset. Log in with your new password.");
			navigate("/login");
		} catch (error) {
			setLinkError(getErrorMessage(error) ?? "Something went wrong. Please try again.");
		}
	};

	return (
		<FormContainer
			title="Choose a new password"
			subtitle="Resetting your password signs you out everywhere."
			footer={
				<Link to="/login" className="fw-semibold">
					Back to log in
				</Link>
			}>
			{linkError && (
				<Alert variant="danger">
					{linkError}{" "}
					<Link to="/forgot-password" className="alert-link">
						Request a new link
					</Link>
				</Alert>
			)}
			<Form onSubmit={submitHandler} noValidate>
				<Form.Group className="mb-3" controlId="password">
					<Form.Label>New Password</Form.Label>
					<Form.Control
						type="password"
						placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
						autoComplete="new-password"
						value={password}
						isInvalid={Boolean(formError)}
						onChange={(e) => {
							setPassword(e.target.value);
							setFormError(null);
						}}
					/>
				</Form.Group>
				<Form.Group className="mb-4" controlId="confirmPassword">
					<Form.Label>Confirm New Password</Form.Label>
					<Form.Control
						type="password"
						placeholder="Type it again"
						autoComplete="new-password"
						value={confirmPassword}
						isInvalid={Boolean(formError)}
						onChange={(e) => {
							setConfirmPassword(e.target.value);
							setFormError(null);
						}}
					/>
					{formError && <Form.Control.Feedback type="invalid">{formError}</Form.Control.Feedback>}
				</Form.Group>
				<Button type="submit" className="w-100 py-2" disabled={isLoading}>
					{isLoading && <Spinner size="sm" className="me-2" aria-hidden="true" />}
					Reset password
				</Button>
			</Form>
		</FormContainer>
	);
}

export default ResetPasswordPage;
