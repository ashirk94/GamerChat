import "dotenv/config.js";
import connectDatabase from "./config/database.js";
import { createChatApp } from "./app.js";

// Refuse to start without the settings every request depends on
const REQUIRED_ENV = ["DB_CONNECTION", "JWT_SECRET"] as const;
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missing.length > 0) {
	console.error(
		`Missing required environment variables: ${missing.join(", ")}.\n` +
			"Set them in a .env file, or run `npm run demo` to try the app without one."
	);
	process.exit(1);
}

if (process.env.NODE_ENV === "production" && !process.env.APP_URL) {
	console.warn(
		"APP_URL is not set, so password reset emails will link to http://localhost:3000. " +
			"Set APP_URL to the site's public address."
	);
}

try {
	await connectDatabase(process.env.DB_CONNECTION!);
} catch (error) {
	console.error("Could not connect to MongoDB, shutting down:", error);
	process.exit(1);
}

const { httpServer } = createChatApp();

// Runs the server
const port = process.env.PORT || 4000;
httpServer.listen(port, () => {
	console.log(`Server running on port ${port}`);
});
