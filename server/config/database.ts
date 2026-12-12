import mongoose from "mongoose";

/**
 * Connects to MongoDB. Rejects if the database can't be reached, so the server
 * fails fast at startup instead of running without a database.
 */
async function connectDatabase(connectionString: string): Promise<void> {
	await mongoose.connect(connectionString, { serverSelectionTimeoutMS: 10_000 });
	console.log("MongoDB connection established");

	mongoose.connection.on("disconnected", () => {
		console.error("MongoDB connection lost; requests will fail until it reconnects");
	});
	mongoose.connection.on("reconnected", () => {
		console.log("MongoDB connection re-established");
	});
}

export default connectDatabase;
