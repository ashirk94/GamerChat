import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Button, Form, Spinner } from "react-bootstrap";
import { FaEnvelopeOpenText } from "react-icons/fa";
import { toast } from "react-toastify";
import FormContainer from "../components/FormContainer";
import { useForgotPasswordMutation } from "../slices/usersApiSlice";
import { getErrorMessage } from "../utils/errorMessage";

function ForgotPasswordPage() {
	const [email, setEmail] = useState("");
	const [sentTo, setSentTo] = useState<string | null>(null);
	const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

	const submitHandler = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const address = email.trim();
		if (!address) return;
		try {
			await forgotPassword(address).unwrap();
			setSentTo(address);
		} catch (error) {
			toast.error(getErrorMessage(error) ?? "Something went wrong. Please try again.");
		}
	};

	return (
		<FormContainer
			title="Forgot your password?"
			subtitle="Enter your email and we'll send you a link to reset it."
			footer={
				<>
					Remembered it?{" "}
					<Link to="/login" className="fw-semibold">
						Log in
					</Link>
				</>
			}>
			{sentTo ? (
				<div className="auth-notice" role="status">
					<FaEnvelopeOpenText className="auth-notice-icon" aria-hidden="true" />
					<p className="mb-2 fw-semibold">Check your inbox</p>
					<p className="mb-0">
						If an account exists for <strong>{sentTo}</strong>, we&apos;ve sent a link to reset
						the password. It expires in an hour.
					</p>
				</div>
			) : (
				<Form onSubmit={submitHandler}>
					<Form.Group className="mb-4" controlId="email">
						<Form.Label>Email Address</Form.Label>
						<Form.Control
							type="email"
							placeholder="you@example.com"
							autoComplete="email"
							value={email}
							onChange={(e) => setEmail(e.target.value)}
							required
						/>
					</Form.Group>
					<Button type="submit" className="w-100 py-2" disabled={isLoading || email.trim() === ""}>
						{isLoading && <Spinner size="sm" className="me-2" aria-hidden="true" />}
						Send reset link
					</Button>
				</Form>
			)}
		</FormContainer>
	);
}

export default ForgotPasswordPage;
