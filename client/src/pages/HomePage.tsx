import { Link } from "react-router-dom";
import { Col, Container, Row } from "react-bootstrap";
import { FaBolt, FaLock, FaUsers } from "react-icons/fa";
import { useAppSelector } from "../reduxStore";

const FEATURES = [
	{
		icon: <FaBolt />,
		title: "Real-time messages",
		text: "Messages land instantly, in every tab you have open."
	},
	{
		icon: <FaUsers />,
		title: "Group chats",
		text: "Spin up a group for your squad and plan the next raid."
	},
	{
		icon: <FaLock />,
		title: "Private by default",
		text: "Only the people in a conversation can ever read it."
	}
];

function HomePage() {
	const { userInfo } = useAppSelector((state) => state.auth);

	return (
		<section className="hero">
			<Container fluid="xl">
				<Row className="align-items-center g-5">
					<Col lg={6}>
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
								<div className="d-flex gap-2 mt-4">
									<Link to="/chat" className="btn btn-primary btn-lg px-4">
										Open chats
									</Link>
									<Link to="/profile" className="btn btn-ghost btn-lg px-4">
										Edit profile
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
									Direct messages and group chats that keep up with your game. Free to use,
									and ready in seconds.
								</p>
								<div className="d-flex gap-2 mt-4">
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
					<Col lg={6} className="text-center d-none d-lg-block">
						<img src="/images/gamerchat.png" alt="GamerChat logo" className="hero-art" />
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
