import { Outlet } from "react-router-dom";
import Header from "./components/Header";
import FriendsNotifier from "./components/FriendsNotifier";
import SocketProvider from "./components/SocketProvider";
import { useAppSelector } from "./reduxStore";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

function App() {
	const loggedIn = useAppSelector((state) => Boolean(state.auth.userInfo));

	return (
		<SocketProvider>
			<div className="app-shell">
				<Header />
				<ToastContainer position="bottom-right" theme="dark" autoClose={4000} />
				{loggedIn && <FriendsNotifier />}
				<main className="app-main">
					<Outlet />
				</main>
			</div>
		</SocketProvider>
	);
}

export default App;
