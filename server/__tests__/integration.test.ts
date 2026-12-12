/**
 * End-to-end tests against a real (in-memory) MongoDB: the REST API, persistence,
 * and live delivery over Socket.IO, exercised the way the client uses them.
 */
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import { createChatApp, type ChatApp } from "../app.js";
import { setChatServer } from "../realtime.js";
import { seedDemoData, DEMO_GROUP, DEMO_PASSWORD, DEMO_USERS } from "../demo/seed.js";

jest.setTimeout(60_000);
process.env.JWT_SECRET = "integration-test-secret";

interface Received {
	event: string;
	msg: {
		_id?: string;
		text?: string;
		sender?: string;
		recipient?: string;
		recipientGroup?: string;
		type?: string;
		user?: string;
	};
}

let mongo: MongoMemoryServer;
let chat: ChatApp;
let baseUrl: string;
const cookies: Record<string, string> = {};
const logs: Record<string, Received[]> = {};
const sockets: ClientSocket[] = [];
const GROUP_ID = DEMO_GROUP._id.toString();
const CAROL_ID = DEMO_USERS[2]._id.toString();

async function login(email: string): Promise<string> {
	const res = await fetch(`${baseUrl}/api/users/auth`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password: DEMO_PASSWORD })
	});
	expect(res.status).toBe(201);
	return res.headers.get("set-cookie")!.split(";")[0];
}

// Response bodies are loosely typed: tests assert on their shape directly
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function api(user: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
	const res = await fetch(`${baseUrl}${path}`, {
		method,
		headers: { "Content-Type": "application/json", cookie: cookies[user] },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return { status: res.status, body: await res.json() };
}

/** Connects a socket for `user` and records everything it receives under `name`. */
function listen(user: string, name: string): Promise<void> {
	const socket = ioClient(baseUrl, {
		transports: ["websocket"],
		reconnection: false,
		forceNew: true,
		extraHeaders: { cookie: cookies[user] }
	});
	sockets.push(socket);
	logs[name] = [];
	socket.on("chat-message", (msg) => logs[name].push({ event: "chat-message", msg }));
	socket.on("group-message", (msg) => logs[name].push({ event: "group-message", msg }));
	socket.on("friends-updated", (msg) => logs[name].push({ event: "friends-updated", msg }));
	return new Promise((resolve, reject) => {
		socket.once("connect", () => resolve());
		socket.once("connect_error", reject);
	});
}

const got = (name: string, text: string) => logs[name].filter((r) => r.msg.text === text);
const friendEvents = (name: string) =>
	logs[name].filter((r) => r.event === "friends-updated").map((r) => r.msg);

async function waitFor(condition: () => boolean, what: string) {
	const deadline = Date.now() + 5000;
	while (!condition()) {
		if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

beforeAll(async () => {
	mongo = await MongoMemoryServer.create();
	await mongoose.connect(mongo.getUri("gamerchat-integration"));
	await seedDemoData();

	chat = createChatApp([]);
	await new Promise<void>((resolve) => chat.httpServer.listen(0, resolve));
	baseUrl = `http://localhost:${(chat.httpServer.address() as AddressInfo).port}`;

	for (const user of DEMO_USERS) {
		cookies[user.displayName] = await login(user.email);
	}
	await listen("alice", "alice-tab2"); // alice's other browser tab
	await listen("bob", "bob");
	await listen("carol", "carol");
});

afterAll(async () => {
	sockets.forEach((socket) => socket.disconnect());
	chat.io.close(); // also closes the HTTP server
	setChatServer(null);
	await mongoose.disconnect();
	await mongo.stop();
});

describe("direct messages", () => {
	test("are saved, then delivered live to the recipient and the sender's other tabs", async () => {
		const res = await api("alice", "POST", "/api/messages", { text: "live hello", recipient: "bob" });
		expect(res.status).toBe(201);
		const savedId = res.body._id;
		expect(savedId).toEqual(expect.any(String));

		await waitFor(() => got("bob", "live hello").length > 0, "bob to receive the message");
		await waitFor(() => got("alice-tab2", "live hello").length > 0, "alice's other tab");
		await settle();

		// Exactly one copy each, carrying the saved message's id and real sender
		expect(got("bob", "live hello")).toEqual([
			{
				event: "chat-message",
				msg: expect.objectContaining({ _id: savedId, sender: "alice", recipient: "bob" })
			}
		]);
		expect(got("alice-tab2", "live hello")).toHaveLength(1);
		expect(got("carol", "live hello")).toHaveLength(0);

		// And it really was persisted
		const history = await api("bob", "GET", "/api/messages/bob");
		expect(history.body.map((m: { _id: string }) => m._id)).toContain(savedId);
	});

	test("failed sends are not broadcast", async () => {
		const empty = await api("alice", "POST", "/api/messages", { text: "", recipient: "bob" });
		const unknown = await api("alice", "POST", "/api/messages", { text: "ghost", recipient: "nobody" });
		expect(empty.status).toBe(400);
		expect(unknown.status).toBe(404);

		await settle();
		expect(got("bob", "")).toHaveLength(0);
		expect(got("alice-tab2", "ghost")).toHaveLength(0);
	});
});

describe("group messages", () => {
	test("reach online members without the client joining anything", async () => {
		const res = await api("alice", "POST", `/api/groups/${GROUP_ID}/message`, {
			message: "raid time"
		});
		expect(res.status).toBe(201);

		await waitFor(() => got("bob", "raid time").length > 0, "bob to receive the group message");
		await settle();
		expect(got("bob", "raid time")[0]).toEqual({
			event: "group-message",
			msg: expect.objectContaining({ _id: res.body._id, sender: "alice", recipientGroup: GROUP_ID })
		});
		expect(got("carol", "raid time")).toHaveLength(0); // not a member
	});

	test("a newly created group is live for its online members immediately", async () => {
		const created = await api("carol", "POST", "/api/groups", {
			name: "Carol's Crew",
			userIds: [DEMO_USERS[1]._id.toString()] // bob
		});
		expect(created.status).toBe(201);

		const sent = await api("carol", "POST", `/api/groups/${created.body._id}/message`, {
			message: "welcome to the crew"
		});
		expect(sent.status).toBe(201);

		await waitFor(() => got("bob", "welcome to the crew").length > 0, "bob to receive it");
		await settle();
		expect(got("alice-tab2", "welcome to the crew")).toHaveLength(0); // not a member
	});

	test("a member added later receives live messages without reconnecting", async () => {
		const added = await api("alice", "PUT", `/api/groups/${GROUP_ID}/add-user`, {
			userId: CAROL_ID
		});
		expect(added.status).toBe(200);

		await api("bob", "POST", `/api/groups/${GROUP_ID}/message`, { message: "hi carol" });
		await waitFor(() => got("carol", "hi carol").length > 0, "carol to receive it");
	});
});

describe("deleting a chat", () => {
	const groupTexts = async (user: string) =>
		(await api(user, "GET", `/api/groups/${GROUP_ID}/messages`)).body.map(
			(m: { text: string }) => m.text
		);

	test("deleting a group chat hides its history for that user only", async () => {
		expect(await groupTexts("bob")).toContain("Raid starts at 9");

		const res = await api("bob", "POST", `/api/groups/${GROUP_ID}/delete`);
		expect(res.status).toBe(200);

		expect(await groupTexts("bob")).toEqual([]);
		expect(await groupTexts("alice")).toContain("Raid starts at 9"); // others unaffected

		// Bob is still a member: new messages reach him and appear in his history
		await api("alice", "POST", `/api/groups/${GROUP_ID}/message`, { message: "after delete" });
		await waitFor(() => got("bob", "after delete").length > 0, "bob to receive the new message");
		expect(await groupTexts("bob")).toEqual(["after delete"]);
	});

	test("deleting a direct chat hides it for that user only", async () => {
		const texts = async (user: string) =>
			(await api(user, "GET", `/api/messages/${user}`)).body
				.filter((m: { recipient?: string }) => m.recipient)
				.map((m: { text: string }) => m.text);

		expect(await texts("carol")).toContain("Alice should never be able to read this");
		const res = await api("carol", "POST", "/api/messages/delete", { recipient: "bob" });
		expect(res.status).toBe(200);

		expect(await texts("carol")).not.toContain("Alice should never be able to read this");
		expect(await texts("bob")).toContain("Alice should never be able to read this");
	});
});

describe("friends", () => {
	const names = (users: { displayName: string }[]) => users.map((u) => u.displayName).sort();
	const friendsOf = async (user: string) => (await api(user, "GET", "/api/friends")).body;

	let daveId: string;

	beforeAll(async () => {
		// A fresh user with no friends yet
		const res = await fetch(`${baseUrl}/api/users`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ displayName: "dave", email: "dave@demo.test", password: "pw123456" })
		});
		expect(res.status).toBe(201);
		cookies.dave = res.headers.get("set-cookie")!.split(";")[0];
		daveId = ((await res.json()) as { _id: string })._id;
	});

	test("the list shows friends and requests, with public fields only", async () => {
		const res = await api("alice", "GET", "/api/friends");
		expect(res.status).toBe(200);
		expect(names(res.body.friends)).toEqual(["bob"]);
		expect(res.body.incoming.map((r: { user: { displayName: string } }) => r.user.displayName)).toEqual([
			"carol"
		]);
		expect(res.body.outgoing).toEqual([]);
		expect(Object.keys(res.body.friends[0]).sort()).toEqual(
			["_id", "displayName", "friendsSince", "profilePicture"].sort()
		);
		expect(JSON.stringify(res.body)).not.toMatch(/password|email|phone/);
	});

	test("accepting a request makes both users friends and notifies the sender live", async () => {
		const requestId = (await friendsOf("alice")).incoming[0].requestId;
		const res = await api("alice", "POST", `/api/friends/requests/${requestId}/accept`);
		expect(res.status).toBe(200);

		expect(names((await friendsOf("alice")).friends)).toEqual(["bob", "carol"]);
		expect(names((await friendsOf("carol")).friends)).toEqual(["alice", "bob"]);
		await waitFor(
			() => friendEvents("carol").some((e) => e.type === "request-accepted" && e.user === "alice"),
			"carol to be told alice accepted"
		);
	});

	test("sending a request notifies the recipient live, and only they can accept it", async () => {
		const res = await api("dave", "POST", "/api/friends/requests", { displayName: "ALICE" });
		expect(res.status).toBe(201);
		expect(res.body.status).toBe("pending");

		await waitFor(
			() => friendEvents("alice-tab2").some((e) => e.type === "request-received" && e.user === "dave"),
			"alice to be told about dave's request"
		);
		expect((await friendsOf("dave")).outgoing).toHaveLength(1);

		// Nobody else can accept it, and the sender can't accept their own request
		expect((await api("bob", "POST", `/api/friends/requests/${res.body.requestId}/accept`)).status).toBe(404);
		expect((await api("dave", "POST", `/api/friends/requests/${res.body.requestId}/accept`)).status).toBe(404);
	});

	test("invalid requests are rejected", async () => {
		const send = (user: string, displayName: unknown) =>
			api(user, "POST", "/api/friends/requests", { displayName });

		expect((await send("dave", "dave")).status).toBe(400); // yourself
		expect((await send("dave", "nobody")).status).toBe(404); // unknown user
		expect((await send("dave", "alice")).status).toBe(400); // already sent
		expect((await send("alice", "bob")).status).toBe(400); // already friends
		expect((await send("dave", { $ne: null })).status).toBe(400); // operator injection
		expect((await api("dave", "POST", "/api/friends/requests/not-an-id/accept")).status).toBe(400);
	});

	test("declining removes the request quietly", async () => {
		const requestId = (await friendsOf("alice")).incoming.find(
			(r: { user: { displayName: string } }) => r.user.displayName === "dave"
		).requestId;
		const res = await api("alice", "POST", `/api/friends/requests/${requestId}/decline`);
		expect(res.status).toBe(200);
		expect((await friendsOf("dave")).outgoing).toEqual([]);
		expect((await friendsOf("alice")).incoming).toEqual([]);
	});

	test("asking someone who already asked you accepts their request", async () => {
		await api("dave", "POST", "/api/friends/requests", { displayName: "bob" });
		const res = await api("bob", "POST", "/api/friends/requests", { displayName: "dave" });
		expect(res.status).toBe(200);
		expect(res.body.status).toBe("accepted");
		expect(names((await friendsOf("dave")).friends)).toEqual(["bob"]);
	});

	test("the sender can cancel a pending request, and nobody else can", async () => {
		const sent = await api("dave", "POST", "/api/friends/requests", { displayName: "carol" });
		expect((await api("carol", "DELETE", `/api/friends/requests/${sent.body.requestId}`)).status).toBe(404);
		expect((await api("dave", "DELETE", `/api/friends/requests/${sent.body.requestId}`)).status).toBe(200);
		expect((await friendsOf("carol")).incoming).toEqual([]);
	});

	test("either friend can remove the friendship", async () => {
		expect((await api("bob", "DELETE", `/api/friends/${daveId}`)).status).toBe(200);
		expect(names((await friendsOf("dave")).friends)).toEqual([]);
		expect(names((await friendsOf("bob")).friends)).not.toContain("dave");
		// Removing someone who isn't your friend is a 404
		expect((await api("bob", "DELETE", `/api/friends/${daveId}`)).status).toBe(404);
	});

	test("friendships survive a rename", async () => {
		expect((await api("carol", "PUT", "/api/users/profile", { displayName: "caroline" })).status).toBe(200);
		expect(names((await friendsOf("alice")).friends)).toEqual(["bob", "caroline"]);
	});
});
