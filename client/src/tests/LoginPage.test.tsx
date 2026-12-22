import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { toast } from "react-toastify";
import { renderWithProviders } from "../test-utils";
import LoginPage from "../pages/LoginPage";
import { useLoginMutation } from "../slices/usersApiSlice";

vi.mock("../slices/usersApiSlice", () => ({
	useLoginMutation: vi.fn()
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
	...(await vi.importActual<typeof import("react-router-dom")>("react-router-dom")),
	useNavigate: () => mockNavigate
}));

const mockLogin = vi.fn();

beforeEach(() => {
	vi.clearAllMocks();
	localStorage.clear();
	vi.mocked(useLoginMutation).mockReturnValue([mockLogin, { isLoading: false }] as never);
});

async function renderLogin() {
	let result!: ReturnType<typeof renderWithProviders>;
	await act(async () => {
		result = renderWithProviders(<LoginPage />);
	});
	return result;
}

function fillAndSubmit(email: string, password: string) {
	fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: email } });
	fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: password } });
	fireEvent.click(screen.getByRole("button", { name: "Log In" }));
}

describe("LoginPage", () => {
	test("renders the login form", async () => {
		await renderLogin();
		expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
		expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/register");
	});

	test("a successful login stores the user and goes to the home page", async () => {
		const user = { _id: "a", email: "alice@demo.test", displayName: "alice" };
		mockLogin.mockReturnValue({ unwrap: () => Promise.resolve(user) });
		const { store } = await renderLogin();

		fillAndSubmit("alice@demo.test", "password123");

		await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"));
		expect(mockLogin).toHaveBeenCalledWith({ email: "alice@demo.test", password: "password123" });
		expect(store.getState().auth.userInfo).toEqual(user);
		expect(JSON.parse(localStorage.getItem("userInfo")!)).toEqual(user);
	});

	test("a failed login shows the server's message and stays on the page", async () => {
		mockLogin.mockReturnValue({
			unwrap: () => Promise.reject({ data: { message: "Invalid email or password" } })
		});
		const { store } = await renderLogin();

		fillAndSubmit("alice@demo.test", "wrong");

		await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Invalid email or password"));
		expect(mockNavigate).not.toHaveBeenCalled();
		expect(store.getState().auth.userInfo).toBeNull();
	});
});
