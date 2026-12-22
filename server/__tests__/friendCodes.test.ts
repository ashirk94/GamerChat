/**
 * Usernames, friend codes, and user search against a real (in-memory) MongoDB.
 */
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createChatApp, type ChatApp } from "../app.js";
import { seedDemoData, DEMO_PASSWORD, DEMO_USERS } from "../demo/seed.js";
import User from "../models/UserModel.js";
import {
	generateFriendCode,
	parseFriendCode,
	usernameFromDisplayName
} from "../utils/handles.js";

jest.setTimeout(60_000);
process.env.JWT_SECRET = "friend-code-test-secret";

let mongo: MongoMemoryServer;
let chat: ChatApp;
let baseUrl: string;
const cookies: Record<string, string> = {};
const [AISHA, MATEO, MEI, PRIYA, KWAME] = DEMO_USERS;

async function call(as: string | null, method: string, path: string, body?: unknown) {
	const res = await fetch(`${baseUrl}/api${path}`, {
		method,
		headers: { "Content-Type": "application/json", ...(as ? { Cookie: cookies[as] } : {}) },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return { status: res.status, body: (await res.json()) as any, headers: res.headers };
}

beforeAll(async () => {
	mongo = await MongoMemoryServer.create();
	await mongoose.connect(mongo.getUri("friend-code-test"));
	await seedDemoData();
	chat = createChatApp();
	await new Promise<void>((resolve) => chat.httpServer.listen(0, resolve));
	baseUrl = `http://localhost:${(chat.httpServer.address() as AddressInfo).port}`;
	for (const user of DEMO_USERS) {
		const res = await call(null, "POST", "/users/auth", { email: user.email, password: DEMO_PASSWORD });
		cookies[user.displayName.toLowerCase()] = res.headers.get("set-cookie")!.split(";")[0];
	}
});

afterAll(async () => {
	chat.io.close();
	await new Promise((resolve) => chat.httpServer.close(resolve));
	await mongoose.disconnect();
	await mongo.stop();
});

describe("helpers", () => {
	test("friend codes have the right shape and are parsed case-insensitively", () => {
		const code = generateFriendCode();
		expect(parseFriendCode(code)).toBe(code);
		expect(parseFriendCode(` ${code.toLowerCase()} `)).toBe(code);
		expect(parseFriendCode("ABCD1234")).toBeNull();
		expect(parseFriendCode("ABCO-1234")).toBeNull(); // no O or 1
	});

	test("usernames are derived from display names", () => {
		expect(usernameFromDisplayName("Mei Chen!")).toBe("mei_chen");
		expect(usernameFromDisplayName("A")).toBe("a_player");
	});
});

describe("accounts", () => {
	test("registering without a username derives one, and adds a friend code", async () => {
		const res = await call(null, "POST", "/users", {
			displayName: "Zed Zero",
			email: "zed@demo.test",
			password: "password123"
		});
		expect(res.status).toBe(201);
		expect(res.body.username).toBe("zed_zero");
		const saved = await User.findOne({ email: "zed@demo.test" });
		expect(saved?.friendCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
	});

	test("derived usernames avoid collisions", async () => {
		const res = await call(null, "POST", "/users", {
			displayName: "Zed  Zero!",
			email: "zed2@demo.test",
			password: "password123"
		});
		expect(res.body.username).toBe("zed_zero2");
	});

	test("registering validates a chosen username", async () => {
		const base = { email: "x@demo.test", password: "password123" };
		expect((await call(null, "POST", "/users", { ...base, displayName: "Xavier", username: "no spaces" })).status).toBe(400);
		expect((await call(null, "POST", "/users", { ...base, displayName: "Xavier", username: "ab" })).status).toBe(400);
		expect((await call(null, "POST", "/users", { ...base, displayName: "Xavier", username: "AISHA" })).status).toBe(400);
		const ok = await call(null, "POST", "/users", { ...base, displayName: "Xavier", username: "@Xav_99" });
		expect(ok.status).toBe(201);
		expect(ok.body.username).toBe("xav_99");
	});

	test("your profile includes your username and friend code, and you can change the username", async () => {
		const profile = await call("mei", "GET", "/users/profile");
		expect(profile.body.username).toBe(MEI.username);
		expect(profile.body.friendCode).toBe(MEI.friendCode);

		const form = new FormData();
		form.append("username", "mei_plays");
		const res = await fetch(`${baseUrl}/api/users/profile`, { method: "PUT", headers: { Cookie: cookies.mei }, body: form });
		expect(res.status).toBe(200);
		expect(((await res.json()) as any).username).toBe("mei_plays");

		const taken = new FormData();
		taken.append("username", "aisha");
		const clash = await fetch(`${baseUrl}/api/users/profile`, { method: "PUT", headers: { Cookie: cookies.mei }, body: taken });
		expect(clash.status).toBe(400);
	});

	test("other people's profiles show a username but never a friend code, and can be opened by username", async () => {
		const res = await call("aisha", "GET", "/users/user/kwame");
		expect(res.status).toBe(200);
		expect(res.body.displayName).toBe("Kwame");
		expect(res.body.username).toBe("kwame");
		expect(res.body.friendCode).toBeUndefined();
	});

	test("resetting your friend code invalidates the old one", async () => {
		const before = (await call("priya", "GET", "/users/profile")).body.friendCode;
		const reset = await call("priya", "POST", "/users/friend-code/reset");
		expect(reset.status).toBe(200);
		expect(reset.body.friendCode).not.toBe(before);
		expect((await call("aisha", "POST", "/friends/requests", { identifier: before })).status).toBe(404);
	});
});

describe("search", () => {
	test("matches the start of a username or display name, excluding yourself", async () => {
		const byName = await call("aisha", "GET", "/users/search?q=ma");
		expect(byName.body.map((u: any) => u.displayName)).toEqual(["Mateo"]);
		expect(byName.body[0].username).toBe("mateo");

		const byAt = await call("aisha", "GET", "/users/search?q=%40kw");
		expect(byAt.body.map((u: any) => u.displayName)).toEqual(["Kwame"]);

		const self = await call("aisha", "GET", "/users/search?q=aisha");
		expect(self.body).toEqual([]);
		expect((await call("aisha", "GET", "/users/search?q=")).body).toEqual([]);
	});

	test("never exposes emails or friend codes, and treats regex as text", async () => {
		const res = await call("aisha", "GET", "/users/search?q=m");
		for (const user of res.body) {
			expect(Object.keys(user).sort()).toEqual(["_id", "displayName", "profilePicture", "username"]);
		}
		expect((await call("aisha", "GET", "/users/search?q=.*")).body).toEqual([]);
	});

	test("requires login", async () => {
		expect((await call(null, "GET", "/users/search?q=a")).status).toBe(401);
	});
});

describe("sending friend requests", () => {
	test("by friend code", async () => {
		const res = await call("mei", "POST", "/friends/requests", { identifier: KWAME.friendCode.toLowerCase() });
		expect(res.status).toBe(201);
		expect(res.body.user.displayName).toBe("Kwame");
	});

	test("by username, with or without @", async () => {
		const res = await call("mateo", "POST", "/friends/requests", { identifier: "@AISHA" });
		expect(res.status).toBe(400); // already friends, so it found her
		expect(res.body.message).toMatch(/already friends/);
	});

	test("by display name still works, including the old field name", async () => {
		expect((await call("kwame", "POST", "/friends/requests", { displayName: "Mateo" })).status).toBe(201);
	});

	test("unknown identifiers and your own code are rejected", async () => {
		expect((await call("aisha", "POST", "/friends/requests", { identifier: "ZZZZ-2222" })).status).toBe(404);
		const own = await call("aisha", "POST", "/friends/requests", { identifier: AISHA.friendCode });
		expect(own.status).toBe(400);
		expect((await call("aisha", "POST", "/friends/requests", { identifier: { $ne: null } })).status).toBe(400);
	});

	test("adding someone you are already friends with by their code is refused", async () => {
		const res = await call("priya", "POST", "/friends/requests", { identifier: MATEO.friendCode });
		expect(res.status).toBe(400); // Priya and Mateo are already friends
	});
});
