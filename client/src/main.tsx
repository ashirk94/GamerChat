import React, { lazy } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "./styles/main.scss";
import {
	createBrowserRouter,
	createRoutesFromElements,
	Route,
	RouterProvider
} from "react-router-dom";
import store from "./reduxStore";
import { Provider } from "react-redux";
import App from "./App";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ErrorPage from "./pages/ErrorPage";
import ProtectedRoute from "./components/ProtectedRoute";

// The landing, login and register pages load up front. Everything else is split
// into its own chunk and fetched the first time the page is visited.
const ChatPage = lazy(() => import("./pages/ChatPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const FriendsPage = lazy(() => import("./pages/FriendsPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const UserProfilePage = lazy(() => import("./pages/UserProfilePage"));
const ForumPage = lazy(() => import("./pages/ForumPage"));
const ForumPostPage = lazy(() => import("./pages/ForumPostPage"));
const GroupDetailsPage = lazy(() => import("./pages/GroupDetailsPage"));

// Using React Router to route to our pages
const router = createBrowserRouter(
	createRoutesFromElements(
		<Route path="/" element={<App />} errorElement={<ErrorPage />}>
			<Route index={true} path="/" element={<HomePage />} />
			<Route path="/login" element={<LoginPage />} />
			<Route path="/register" element={<RegisterPage />} />
			<Route path="/forgot-password" element={<ForgotPasswordPage />} />
			<Route path="/reset-password/:token" element={<ResetPasswordPage />} />
			<Route
				path="/u/:displayName"
				element={
					<ProtectedRoute>
						<UserProfilePage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/groups/:groupId"
				element={
					<ProtectedRoute>
						<GroupDetailsPage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/profile"
				element={
					<ProtectedRoute>
						<ProfilePage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/friends"
				element={
					<ProtectedRoute>
						<FriendsPage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/forum"
				element={
					<ProtectedRoute>
						<ForumPage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/forum/:postId"
				element={
					<ProtectedRoute>
						<ForumPostPage />
					</ProtectedRoute>
				}
			/>
			<Route
				path="/chat"
				element={
					<ProtectedRoute>
						<ChatPage />
					</ProtectedRoute>
				}
			/>
		</Route>
	)
);

ReactDOM.createRoot(document.getElementById("root")!).render(
	<Provider store={store}>
		<React.StrictMode>
			<RouterProvider router={router} />
		</React.StrictMode>
	</Provider>
);
