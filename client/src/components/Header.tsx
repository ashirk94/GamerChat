import { Link, NavLink, useNavigate } from "react-router-dom";
import { Badge, Container, Dropdown, Nav, Navbar } from "react-bootstrap";
import { FaSignOutAlt, FaUser, FaComments, FaUserFriends, FaUsers } from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "../reduxStore";
import { useLogoutMutation } from "../slices/usersApiSlice";
import { logout, clearProfile } from "../slices/authSlice";
import { apiSlice } from "../slices/apiSlice";
import { useGetFriendsQuery } from "../slices/friendsApiSlice";
import Avatar from "./Avatar";

function Header() {
	const { userInfo } = useAppSelector((state) => state.auth);
	const dispatch = useAppDispatch();
	const navigate = useNavigate();
	const [logoutApiCall] = useLogoutMutation();
	const { data: friendsData } = useGetFriendsQuery(undefined, { skip: !userInfo });
	const pendingRequests = friendsData?.incoming.length ?? 0;

	const logoutHandler = async () => {
		try {
			dispatch(clearProfile());
			await logoutApiCall().unwrap();
			dispatch(logout());
			// Drop cached API data so the next user on this tab never sees it
			dispatch(apiSlice.util.resetApiState());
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
						<img src="/images/logo-mark.svg" alt="" className="brand-mark" />
						<span>
							Gamer<span className="brand-accent">Chat</span>
						</span>
					</Navbar.Brand>

					{userInfo && (
						<Nav className="me-auto ms-1 ms-sm-2 flex-row gap-1">
							<Nav.Link as={NavLink} to="/chat">
								<FaComments aria-hidden="true" />
								<span className="nav-label">Chat</span>
							</Nav.Link>
							<Nav.Link as={NavLink} to="/friends">
								<FaUserFriends aria-hidden="true" />
								<span className="nav-label">Friends</span>
								{pendingRequests > 0 && (
									<Badge
										pill
										bg="primary"
										aria-label={`${pendingRequests} pending friend request${pendingRequests === 1 ? "" : "s"}`}>
										{pendingRequests}
									</Badge>
								)}
							</Nav.Link>
							<Nav.Link as={NavLink} to="/forum">
								<FaUsers aria-hidden="true" />
								<span className="nav-label">Forum</span>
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
