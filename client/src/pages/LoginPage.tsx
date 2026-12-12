import { useState, useEffect, type FormEvent } from "react";
import FormContainer from "../components/FormContainer";
import { Link, useNavigate } from "react-router-dom";
import { Button, Form, Spinner } from "react-bootstrap";
import { toast } from "react-toastify";
import { useAppDispatch, useAppSelector } from "../reduxStore";
import { useLoginMutation } from "../slices/usersApiSlice";
import { setCredentials } from "../slices/authSlice";
import { getErrorMessage } from "../utils/errorMessage";

function LoginPage() {
	// State variables to store email and password input values
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");

	const navigate = useNavigate();
	const dispatch = useAppDispatch();

	const [login, { isLoading }] = useLoginMutation();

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

		try {
			const res = await login({ email, password }).unwrap();
			dispatch(setCredentials({ ...res }));
			navigate("/"); // Redirects to home page on successful login
		} catch (error) {
			toast.error(getErrorMessage(error));
			console.error("Failed to login: ", error);
		}
	};

	return (
		<FormContainer
			title="Welcome back"
			subtitle="Log in to pick up where your squad left off."
			footer={
				<>
					New to GamerChat?{" "}
					<Link to="/register" className="fw-semibold">
						Sign up
					</Link>
				</>
			}>
			<Form onSubmit={submitHandler}>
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
				<Form.Group className="mb-4" controlId="password">
					<div className="d-flex justify-content-between align-items-baseline">
						<Form.Label>Password</Form.Label>
						<Link to="/forgot-password" className="small fw-semibold">
							Forgot password?
						</Link>
					</div>
					<Form.Control
						type="password"
						placeholder="Your password"
						autoComplete="current-password"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
					/>
				</Form.Group>

				<Button type="submit" className="w-100 py-2" disabled={isLoading}>
					{isLoading && <Spinner size="sm" className="me-2" aria-hidden="true" />}
					Log In
				</Button>
			</Form>
		</FormContainer>
	);
}

export default LoginPage;
