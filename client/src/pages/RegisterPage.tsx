import { useState, useEffect, type FormEvent } from "react";
import FormContainer from "../components/FormContainer";
import { Link, useNavigate } from "react-router-dom";
import { Button, Form, Spinner } from "react-bootstrap";
import { toast } from "react-toastify";
import { useAppDispatch, useAppSelector } from "../reduxStore";
import { useRegisterMutation } from "../slices/usersApiSlice";
import { setCredentials } from "../slices/authSlice";
import { getErrorMessage } from "../utils/errorMessage";

function RegisterPage() {
	// State variables to store form input values
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [displayName, setDisplayName] = useState("");
	const [username, setUsername] = useState("");

	const navigate = useNavigate();
	const dispatch = useAppDispatch();

	const [register, { isLoading }] = useRegisterMutation();

	const { userInfo } = useAppSelector((state) => state.auth);

	// Redirects to home page if user is already logged in
	useEffect(() => {
		if (userInfo) {
			navigate("/");
		}
	}, [userInfo, navigate]);

	// Event handler for handling form submission
	const submitHandler = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();

		if (password !== confirmPassword) {
			toast.error("Passwords do not match");
			return;
		}

		try {
			const res = await register({
				displayName,
				username: username.trim() || undefined,
				email,
				password
			}).unwrap();
			dispatch(setCredentials({ ...res }));
			navigate("/"); // Redirects to home page on successful registration
		} catch (error) {
			toast.error(getErrorMessage(error));
			console.error("Failed to register: ", error);
		}
	};

	return (
		<FormContainer
			title="Create your account"
			subtitle="Join GamerChat and start messaging your squad."
			footer={
				<>
					Already have an account?{" "}
					<Link to="/login" className="fw-semibold">
						Log In
					</Link>
				</>
			}>
			<Form onSubmit={submitHandler}>
				<Form.Group className="mb-3" controlId="displayName">
					<Form.Label>Display Name</Form.Label>
					<Form.Control
						type="text"
						placeholder="How others will see you"
						autoComplete="username"
						value={displayName}
						onChange={(e) => setDisplayName(e.target.value)}
					/>
				</Form.Group>
				<Form.Group className="mb-3" controlId="username">
					<Form.Label>Username (optional)</Form.Label>
					<Form.Control
						type="text"
						placeholder="e.g. night_owl"
						autoComplete="off"
						maxLength={20}
						value={username}
						onChange={(e) => setUsername(e.target.value)}
					/>
					<Form.Text className="form-help">
						Friends can find you with it. Leave it blank and we&apos;ll make one from your display name.
					</Form.Text>
				</Form.Group>
				<Form.Group className="mb-3" controlId="email">
					<Form.Label>Email Address</Form.Label>
					<Form.Control
						type="email"
						placeholder="you@example.com"
						autoComplete="email"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
					/>
				</Form.Group>
				<Form.Group className="mb-3" controlId="password">
					<Form.Label>Password</Form.Label>
					<Form.Control
						type="password"
						placeholder="Choose a password"
						autoComplete="new-password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
					/>
				</Form.Group>
				<Form.Group className="mb-4" controlId="confirmPassword">
					<Form.Label>Confirm Password</Form.Label>
					<Form.Control
						type="password"
						placeholder="Type it again"
						autoComplete="new-password"
						value={confirmPassword}
						onChange={(e) => setConfirmPassword(e.target.value)}
					/>
				</Form.Group>

				<Button type="submit" className="w-100 py-2" disabled={isLoading}>
					{isLoading && <Spinner size="sm" className="me-2" aria-hidden="true" />}
					Sign Up
				</Button>
			</Form>
		</FormContainer>
	);
}

export default RegisterPage;
