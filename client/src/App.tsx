import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import Header from "./components/Header";
import Loader from "./components/Loader";
import LiveNotifier from "./components/LiveNotifier";
import PresenceProvider from "./components/PresenceProvider";
import SocketProvider from "./components/SocketProvider";
import { useAppSelector } from "./reduxStore";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

function App() {
	const loggedIn = useAppSelector((state) => Boolean(state.auth.userInfo));

	return (
		<SocketProvider>
			<PresenceProvider>
			<div className="app-shell">
				<Header />
				<ToastContainer position="bottom-right" theme="dark" autoClose={4000} />
				{loggedIn && <LiveNotifier />}
				<main className="app-main">
					<Suspense
						fallback={
							<div className="page-loader">
								<Loader />
							</div>
						}>
						<Outlet />
					</Suspense>
				</main>
			</div>
			</PresenceProvider>
		</SocketProvider>
	);
}

export default App;
