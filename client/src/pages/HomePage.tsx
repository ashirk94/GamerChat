import { Link } from "react-router-dom";
import { Col, Container, Row } from "react-bootstrap";
import { FaBolt, FaLock, FaUserFriends } from "react-icons/fa";
import { useAppSelector } from "../reduxStore";
import Avatar from "../components/Avatar";

const FEATURES = [
	{
		icon: <FaBolt />,
		title: "Real-time messages",
		text: "Messages land instantly, in every tab you have open."
	},
	{
		icon: <FaUserFriends />,
		title: "Friends and groups",
		text: "Add your friends, then spin up a group for the whole squad."
	},
	{
		icon: <FaLock />,
		title: "Private by default",
		text: "Only friends can message you, and only members can read a group."
	}
];

/** The logo with a few example chat bubbles floating around it (decorative). */
function HeroVisual() {
	return (
		<div className="hero-visual" aria-hidden="true">
			<div className="hero-ring" />
			<img src="/images/logo-mark.svg" alt="" className="hero-mark" />
			<div className="hero-chip hero-chip-1">
				<Avatar name="Karim" size={30} />
				<div>
					<strong>Karim</strong>
					<span>Raid starts at 9</span>
				</div>
			</div>
			<div className="hero-chip hero-chip-2">
				<Avatar name="Imani" size={30} />
				<div>
					<strong>Imani</strong>
					<span>GG! Same time tomorrow?</span>
				</div>
			</div>
			<div className="hero-chip hero-chip-3">
				<span className="dot" />
				Your squad is online
			</div>
		</div>
	);
}

function HomePage() {
	const { userInfo } = useAppSelector((state) => state.auth);

	return (
		<section className="hero">
			<Container fluid="xl">
				<Row className="align-items-center g-5">
					<Col lg={6}>
						<img src="/images/logo-mark.svg" alt="" className="hero-mark-sm d-lg-none" />
						<span className="hero-eyebrow">
							<span className="dot" />
							Chat built for gamers
						</span>
						{userInfo ? (
							<>
								<h1 className="hero-title">
									Welcome back, <span className="gradient-text">{userInfo.displayName}</span>
								</h1>
								<p className="hero-lead">
									Your squad is waiting. Jump back into your direct messages and group
									chats.
								</p>
								<div className="d-flex flex-wrap gap-2 mt-4">
									<Link to="/chat" className="btn btn-primary btn-lg px-4">
										Open chats
									</Link>
									<Link to="/friends" className="btn btn-ghost btn-lg px-4">
										Find friends
									</Link>
								</div>
							</>
						) : (
							<>
								<h1 className="hero-title">
									Talk tactics with your <span className="gradient-text">squad</span>, in real
									time
								</h1>
								<p className="hero-lead">
									Direct messages and group chats with your friends that keep up with your
									game. Free to use, and ready in seconds.
								</p>
								<div className="d-flex flex-wrap gap-2 mt-4">
									<Link to="/register" className="btn btn-primary btn-lg px-4">
										Get started
									</Link>
									<Link to="/login" className="btn btn-ghost btn-lg px-4">
										Log in
									</Link>
								</div>
							</>
						)}
					</Col>
					<Col lg={6} className="d-none d-lg-flex justify-content-center">
						<HeroVisual />
					</Col>
				</Row>

				<div className="feature-list">
					{FEATURES.map((feature) => (
						<div className="feature" key={feature.title}>
							<span className="feature-icon">{feature.icon}</span>
							<h3>{feature.title}</h3>
							<p>{feature.text}</p>
						</div>
					))}
				</div>
			</Container>
		</section>
	);
}

export default HomePage;
