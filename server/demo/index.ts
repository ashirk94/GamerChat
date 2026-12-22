/**
 * Demo mode: runs the real server against a local MongoDB (downloaded
 * automatically, nothing to install) seeded with test accounts, so the app can
 * be tried without a .env file or database.
 *
 *   npm run demo          (server + client)
 *   npm run demo:watch    (same, restarting the server when its code changes)
 *   npm run demo:reset    (delete the saved data to start from the seed again)
 *   npm run server:demo   (server only)
 *
 * Data is kept in .demo-data/ (override with DEMO_DATA_DIR), so messages and
 * friends survive restarts. The seed data is only added to an empty database.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

if (process.env.NODE_ENV === "production") {
	console.error("Demo mode is for local testing only and will not run in production.");
	process.exit(1);
}

// Show error details in API responses while trying things out
process.env.NODE_ENV ??= "development";

const dataDir = path.resolve(process.env.DEMO_DATA_DIR || ".demo-data");
mkdirSync(dataDir, { recursive: true });

console.log("[demo] Starting MongoDB (the first run downloads a MongoDB binary)...");
const mongo = await MongoMemoryServer.create({ instance: { dbPath: dataDir, storageEngine: "wiredTiger" } });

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
const { default: User } = await import("../models/UserModel.js");
const alreadySeeded = (await User.countDocuments()) > 0;
if (!alreadySeeded) await seedDemoData();

console.log(`
[demo] ${alreadySeeded ? `Using the saved demo data in ${dataDir} (run "npm run demo:reset" to start over).` : "Seeded demo data."} Open http://localhost:3000 and log in with password "${DEMO_PASSWORD}":
${DEMO_USERS.map((u) => `         ${u.displayName.padEnd(6)} ${u.email.padEnd(17)} @${u.username.padEnd(9)} friend code ${u.friendCode}`).join("\n")}

[demo] Things to try:
         - Karim and Camila share the group "${DEMO_GROUP.name}" (Karim owns it); Jiwoo is not a member
         - Karim has a friend request from Jiwoo; Imani has one from Arjun; Connor has one from Hannah
         - add a friend by display name, @username, or friend code, e.g. Jiwoo could add Imani with NM8M-3EVC
         - you can only message friends: Karim can message Camila, Imani and Connor, but not Arjun
         - Jiwoo's profile is "Friends Only" and Arjun's is "Private"
         - "Forgot password?" prints the reset link here, since no email server is set up
`);
