/**
 * Demo mode: runs the real server against a throwaway in-memory MongoDB seeded
 * with test accounts, so the app can be tried without a .env file or database.
 *
 *   npm run demo         (server + client)
 *   npm run server:demo  (server only)
 *
 * Nothing is persisted: every start begins from the same seed data.
 */
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

if (process.env.NODE_ENV === "production") {
	console.error("Demo mode is for local testing only and will not run in production.");
	process.exit(1);
}

// Show error details in API responses while trying things out
process.env.NODE_ENV ??= "development";

console.log("[demo] Starting in-memory MongoDB (the first run downloads a MongoDB binary)...");
const mongo = await MongoMemoryServer.create();

// Set before the server loads dotenv; dotenv never overrides existing variables,
// so demo mode can't touch a real database even if a .env file is present.
process.env.DB_CONNECTION = mongo.getUri("gamerchat-demo");
process.env.JWT_SECRET = "gamerchat-demo-secret-not-for-production";

async function shutdown() {
	await mongoose.disconnect();
	await mongo.stop();
	process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await import("../server.js");
await mongoose.connection.asPromise();

const { seedDemoData, DEMO_USERS, DEMO_PASSWORD, DEMO_GROUP } = await import("./seed.js");
await seedDemoData();

console.log(`
[demo] Seeded demo data. Log in at http://localhost:3000 with password "${DEMO_PASSWORD}":
${DEMO_USERS.map((u) => `         ${u.displayName.padEnd(6)} ${u.email}`).join("\n")}

[demo] Things to try:
         - alice and bob share the group "${DEMO_GROUP.name}"; carol is not a member
         - bob and carol have a private conversation alice must not be able to read
         - registering or renaming to "Alice" (any case) should be rejected
         - renaming keeps your message history
         - alice has a pending friend request from carol (see the Friends page)
`);
