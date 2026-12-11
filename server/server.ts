import "dotenv/config.js";
import express from "express";
import cors from "cors";
import path from "path";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { Server as SocketIoServer } from "socket.io";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import connectDatabase from "./config/database.js";
import userRoutes from "./routes/UserRoutes.js";
import messageRoutes from "./routes/MessageRoutes.js";
import groupRoutes from "./routes/GroupRoutes.js";
import type {
	ClientToServerEvents,
	ServerToClientEvents
} from "./types/socket.js";

connectDatabase();

const app = express();

const allowedOrigins = ["http://localhost:3000", "http://localhost:5173"];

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

const server = createServer(app); // http server

// socket io server
const io = new SocketIoServer<ClientToServerEvents, ServerToClientEvents>(
	server,
	{
		cors: {
			origin: allowedOrigins,
			methods: ["GET", "POST"]
		}
	}
);

// Stores users and their socket IDs
const users: Record<string, string> = {};

io.on("connection", (socket) => {
	socket.on("register", (displayName) => {
		users[displayName] = socket.id;
	});

	socket.on("chat-message", (msg) => {
		const recipientSocketId = users[msg.recipient];
		if (recipientSocketId) {
			io.to(recipientSocketId).emit("chat-message", msg);
		}

		// Emits the message back to the sender
		socket.emit("chat-message", msg);
	});

	socket.on("group-message", (msg, groupName) => {
		io.to(groupName).emit("group-message", msg);
	});

	socket.on("join-group", (groupName) => {
		socket.join(groupName);
	});

	socket.on("leave-group", (groupName) => {
		socket.leave(groupName);
	});

	socket.on("disconnect", () => {
		// Removes the user from the users object
		for (const displayName in users) {
			if (users[displayName] === socket.id) {
				delete users[displayName];
				break;
			}
		}
	});
});

// API Routes
app.use("/api/users", userRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/groups", groupRoutes);

// Error handling
app.use(notFound);
app.use(errorHandler);

// Runs the server
const port = process.env.PORT || 4000;
server.listen(port, () => {
	console.log(`Server running on port ${port}`);
});
