import { Outlet } from "react-router-dom";
import Header from "./components/Header";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

function App() {
	return (
		<div className="app-shell">
			<Header />
			<ToastContainer position="bottom-right" theme="dark" autoClose={4000} />
			<main className="app-main">
				<Outlet />
			</main>
		</div>
	);
}

export default App;
