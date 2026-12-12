import "dotenv/config.js";
import connectDatabase from "./config/database.js";
import { createChatApp } from "./app.js";

connectDatabase();

const { httpServer } = createChatApp();

// Runs the server
const port = process.env.PORT || 4000;
httpServer.listen(port, () => {
	console.log(`Server running on port ${port}`);
});
