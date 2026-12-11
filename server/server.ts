import "dotenv/config.js";
import express from "express";
import cors from "cors";
import path from "path";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import connectDatabase from "./config/database.js";
import userRoutes from "./routes/UserRoutes.js";
import messageRoutes from "./routes/MessageRoutes.js";
import groupRoutes from "./routes/GroupRoutes.js";
import { attachSocketServer } from "./socket.js";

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

// socket io server (authenticated with the jwt cookie)
attachSocketServer(server, allowedOrigins);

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
