import { screen, fireEvent, waitFor, act } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { toast } from "react-toastify";
import { renderWithProviders } from "../test-utils";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";

const mockForgot = vi.fn();
const mockReset = vi.fn();
vi.mock("../slices/usersApiSlice", () => ({
	useForgotPasswordMutation: () => [mockForgot, { isLoading: false }],
	useResetPasswordMutation: () => [mockReset, { isLoading: false }]
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
	...(await vi.importActual<typeof import("react-router-dom")>("react-router-dom")),
	useNavigate: () => mockNavigate
}));

const ok = (value: unknown = {}) => ({ unwrap: () => Promise.resolve(value) });
const fail = (message: string) => ({ unwrap: () => Promise.reject({ data: { message } }) });

beforeEach(() => vi.clearAllMocks());

describe("ForgotPasswordPage", () => {
	test("sends the email and then shows the same confirmation whether or not the account exists", async () => {
		mockForgot.mockReturnValue(ok({ message: "If an account exists…" }));
		await act(async () => {
			renderWithProviders(<ForgotPasswordPage />);
		});

		fireEvent.change(screen.getByLabelText("Email Address"), { target: { value: " imani@demo.test " } });
		fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));

		await waitFor(() => expect(mockForgot).toHaveBeenCalledWith("imani@demo.test"));
		expect(await screen.findByRole("status")).toHaveTextContent(
			"If an account exists for imani@demo.test, we've sent a link"
		);
	});
});

describe("ResetPasswordPage", () => {
	async function renderReset(token = "abc123") {
		let result!: ReturnType<typeof renderWithProviders>;
		await act(async () => {
			result = renderWithProviders(
				<Routes>
					<Route path="/reset-password/:token" element={<ResetPasswordPage />} />
				</Routes>,
				{ route: `/reset-password/${token}` }
			);
		});
		return result;
	}

	const fill = (password: string, confirm: string) => {
		fireEvent.change(screen.getByLabelText("New Password"), { target: { value: password } });
		fireEvent.change(screen.getByLabelText("Confirm New Password"), { target: { value: confirm } });
		fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
	};

	test("checks length and matching before calling the server", async () => {
		await renderReset();
		fill("short", "short");
		expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
		fill("longenough1", "different1");
		expect(await screen.findByText("Passwords do not match.")).toBeInTheDocument();
		expect(mockReset).not.toHaveBeenCalled();
	});

	test("resets with the token from the link, logs out locally, and goes to login", async () => {
		mockReset.mockReturnValue(ok());
		const { store } = await renderReset("tok-from-email");
		fill("newpassword1", "newpassword1");

		await waitFor(() =>
			expect(mockReset).toHaveBeenCalledWith({ token: "tok-from-email", password: "newpassword1" })
		);
		expect(mockNavigate).toHaveBeenCalledWith("/login");
		expect(toast.success).toHaveBeenCalled();
		expect(store.getState().auth.userInfo).toBeNull();
	});

	test("an expired link explains the problem and offers a new one", async () => {
		mockReset.mockReturnValue(fail("This reset link is invalid or has expired. Please request a new one."));
		await renderReset();
		fill("newpassword1", "newpassword1");

		expect(await screen.findByText(/invalid or has expired/)).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
			"href",
			"/forgot-password"
		);
		expect(mockNavigate).not.toHaveBeenCalled();
	});
});
