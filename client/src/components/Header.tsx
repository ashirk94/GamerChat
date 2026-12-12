import { Link, NavLink, useNavigate } from "react-router-dom";
import { Container, Dropdown, Nav, Navbar } from "react-bootstrap";
import { FaSignOutAlt, FaUser, FaComments, FaGamepad } from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "../reduxStore";
import { useLogoutMutation } from "../slices/usersApiSlice";
import { logout, clearProfile } from "../slices/authSlice";
import Avatar from "./Avatar";

function Header() {
	const { userInfo } = useAppSelector((state) => state.auth);
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const [logoutApiCall] = useLogoutMutation();

	const logoutHandler = async () => {
		try {
			dispatch(clearProfile());
			await logoutApiCall().unwrap();
			dispatch(logout());
			navigate("/");
		} catch (error) {
			console.error("Failed to log out:", error);
		}
	};

	const profilePicture = userInfo?.profilePicture
		? `data:${userInfo.profilePicture.contentType};base64,${userInfo.profilePicture.data}`
		: null;

	return (
		<header>
			<Navbar className="app-navbar" variant="dark">
				<Container fluid className="px-3 px-lg-4">
					<Navbar.Brand as={Link} to="/">
						<span className="brand-mark" aria-hidden="true">
							<FaGamepad />
						</span>
						<span>
							Gamer<span className="brand-accent">Chat</span>
						</span>
					</Navbar.Brand>

					{userInfo && (
						<Nav className="me-auto ms-2">
							<Nav.Link as={NavLink} to="/chat">
								<FaComments className="me-2" />
								Chat
							</Nav.Link>
						</Nav>
					)}

					<Nav className="ms-auto align-items-center gap-2">
						{userInfo ? (
							<Dropdown align="end">
								<Dropdown.Toggle as="button" className="user-toggle" id="displayname">
									<Avatar name={userInfo.displayName} src={profilePicture} size={32} />
									<span className="d-none d-sm-inline">{userInfo.displayName}</span>
								</Dropdown.Toggle>
								<Dropdown.Menu>
									<Dropdown.Item as={Link} to="/profile">
										<FaUser className="me-2" />
										Profile
									</Dropdown.Item>
									<Dropdown.Divider />
									<Dropdown.Item as="button" onClick={logoutHandler}>
										<FaSignOutAlt className="me-2" />
										Log Out
									</Dropdown.Item>
								</Dropdown.Menu>
							</Dropdown>
						) : (
							<>
								<Link to="/login" className="btn btn-ghost btn-sm px-3">
									Log In
								</Link>
								<Link to="/register" className="btn btn-primary btn-sm px-3">
									Sign Up
								</Link>
							</>
						)}
					</Nav>
				</Container>
			</Navbar>
		</header>
	);
}

export default Header;
