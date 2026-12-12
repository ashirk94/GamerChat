/**
 * Smoke tests against the real application (createChatApp): routing, auth
 * enforcement, and error responses. None of these paths touch the database.
 */
import request from "supertest";
import { createChatApp, type ChatApp } from "../app.js";
import { setChatServer } from "../realtime.js";

let chat: ChatApp;

beforeAll(() => {
	chat = createChatApp([]);
});

afterAll(() => {
	chat.io.close();
	setChatServer(null);
});

describe("routing", () => {
	test("unknown API routes return a JSON 404", async () => {
		const res = await request(chat.app).get("/api/does-not-exist");
		expect(res.status).toBe(404);
		expect(res.body.message).toBe("Not Found - /api/does-not-exist");
	});

	test("the old test-only routes are gone", async () => {
		expect((await request(chat.app).get("/tests/health")).status).toBe(404);
	});
});

describe("authentication is enforced on every protected route", () => {
	const protectedRoutes: [method: "get" | "post" | "put" | "patch" | "delete", path: string][] = [
		["get", "/api/users"],
		["get", "/api/users/profile"],
		["put", "/api/users/profile"],
		["get", "/api/users/user/alice"],
		["get", "/api/messages/alice"],
		["post", "/api/messages"],
		["post", "/api/messages/clear"],
		["post", "/api/messages/delete"],
		["post", "/api/messages/seen"],
		["get", "/api/groups"],
		["post", "/api/groups"],
		["get", "/api/groups/0000000000000000000009a1"],
		["put", "/api/groups/0000000000000000000009a1/add-user"],
		["get", "/api/groups/0000000000000000000009a1/messages"],
		["post", "/api/groups/0000000000000000000009a1/message"],
		["post", "/api/groups/0000000000000000000009a1/delete"],
		["patch", "/api/groups/0000000000000000000009a1"],
		["post", "/api/groups/0000000000000000000009a1/leave"],
		["delete", "/api/groups/0000000000000000000009a1/members/000000000000000000000b0b"],
		["get", "/api/friends"],
		["post", "/api/friends/requests"],
		["post", "/api/friends/requests/000000000000000000000001/accept"],
		["post", "/api/friends/requests/000000000000000000000001/decline"],
		["delete", "/api/friends/requests/000000000000000000000001"],
		["delete", "/api/friends/000000000000000000000b0b"]
	];

	test.each(protectedRoutes)("%s %s without a login returns 401", async (method, path) => {
		const res = await request(chat.app)[method](path);
		expect(res.status).toBe(401);
	});

	test("a forged token is rejected", async () => {
		const res = await request(chat.app)
			.get("/api/users/profile")
			.set("Cookie", "jwt=not.a.real.token");
		expect(res.status).toBe(401);
	});
});

describe("malformed input", () => {
	test("malformed JSON is a 400, not a server error", async () => {
		const res = await request(chat.app)
			.post("/api/users/auth")
			.set("Content-Type", "application/json")
			.send("{not json");
		expect(res.status).toBe(400);
	});
});
