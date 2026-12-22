import express from "express";
import cors from "cors";
import path from "path";
import cookieParser from "cookie-parser";
import { createServer, type Server as HttpServer } from "node:http";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import userRoutes from "./routes/UserRoutes.js";
import messageRoutes from "./routes/MessageRoutes.js";
import groupRoutes from "./routes/GroupRoutes.js";
import friendRoutes from "./routes/FriendRoutes.js";
import forumRoutes from "./routes/ForumRoutes.js";
import { attachSocketServer, type ChatServer } from "./socket.js";
import { setChatServer } from "./realtime.js";

// Origins allowed to call the API cross-origin (local dev servers). The client
// normally talks to the API and socket on its own origin, so this rarely matters.
export const DEFAULT_ALLOWED_ORIGINS = [
	"http://localhost:3000",
	"http://localhost:5173"
];

export interface ChatApp {
	app: express.Express;
	httpServer: HttpServer;
	io: ChatServer;
}

/**
 * Builds the HTTP API and Socket.IO server without connecting to a database or
 * listening on a port, so tests and the demo can start it however they need.
 */
export function createChatApp(allowedOrigins = DEFAULT_ALLOWED_ORIGINS): ChatApp {
	const app = express();

	app.use(express.json({ limit: "10mb" }));
	app.use(express.urlencoded({ limit: "10mb", extended: true }));
	app.use(
		cors({
			origin: allowedOrigins,
			credentials: true
		})
	);
	app.use(cookieParser());

	if (process.env.NODE_ENV === "production") {
		const __dirname = path.resolve();
		// Serves static files from the "client/dist" directory
		app.use(express.static(path.join(__dirname, "client", "dist")));

		// Handles React routing, return all requests to React app
		app.get("*", (req, res, next) => {
			if (req.originalUrl.startsWith("/api")) {
				// Lets API requests be handled by other routes
				next();
			} else {
				res.sendFile(path.join(__dirname, "client", "dist", "index.html"));
			}
		});
	}

	const httpServer = createServer(app);

	// socket io server (authenticated with the jwt cookie); REST controllers
	// broadcast saved messages through it
	const io = attachSocketServer(httpServer, allowedOrigins);
	setChatServer(io);

	// API Routes
	app.use("/api/users", userRoutes);
	app.use("/api/messages", messageRoutes);
	app.use("/api/groups", groupRoutes);
	app.use("/api/friends", friendRoutes);
	app.use("/api/forum", forumRoutes);

	// Error handling
	app.use(notFound);
	app.use(errorHandler);

	return { app, httpServer, io };
}
