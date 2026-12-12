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
import Message from "../models/MessageModel.js";
import User from "../models/UserModel.js";
import { outbox } from "../utils/mailer.js";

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
		groupId?: string;
	};
}

let mongo: MongoMemoryServer;
let chat: ChatApp;
let baseUrl: string;
const cookies: Record<string, string> = {};
const logs: Record<string, Received[]> = {};
const sockets: ClientSocket[] = [];
const GROUP_ID = DEMO_GROUP._id.toString();
const MEI_ID = DEMO_USERS[2]._id.toString();
const KWAME_ID = DEMO_USERS[4]._id.toString();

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
	socket.on("groups-updated", (msg) => logs[name].push({ event: "groups-updated", msg }));
	return new Promise((resolve, reject) => {
		socket.once("connect", () => resolve());
		socket.once("connect_error", reject);
	});
}

const got = (name: string, text: string) => logs[name].filter((r) => r.msg.text === text);
const friendEvents = (name: string) =>
	logs[name].filter((r) => r.event === "friends-updated").map((r) => r.msg);
const groupEvents = (name: string) =>
	logs[name].filter((r) => r.event === "groups-updated").map((r) => r.msg);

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
	await listen("Aisha", "Aisha-tab2"); // Aisha's other browser tab
	await listen("Mateo", "Mateo");
	await listen("Mei", "Mei");
	await listen("Kwame", "Kwame");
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
		const res = await api("Aisha", "POST", "/api/messages", { text: "live hello", recipient: "Mateo" });
		expect(res.status).toBe(201);
		const savedId = res.body._id;
		expect(savedId).toEqual(expect.any(String));

		await waitFor(() => got("Mateo", "live hello").length > 0, "Mateo to receive the message");
		await waitFor(() => got("Aisha-tab2", "live hello").length > 0, "Aisha's other tab");
		await settle();

		// Exactly one copy each, carrying the saved message's id and real sender
		expect(got("Mateo", "live hello")).toEqual([
			{
				event: "chat-message",
				msg: expect.objectContaining({ _id: savedId, sender: "Aisha", recipient: "Mateo" })
			}
		]);
		expect(got("Aisha-tab2", "live hello")).toHaveLength(1);
		expect(got("Mei", "live hello")).toHaveLength(0);

		// And it really was persisted
		const history = await api("Mateo", "GET", "/api/messages/Mateo");
		expect(history.body.map((m: { _id: string }) => m._id)).toContain(savedId);
	});

	test("failed sends are not broadcast", async () => {
		const empty = await api("Aisha", "POST", "/api/messages", { text: "", recipient: "Mateo" });
		const unknown = await api("Aisha", "POST", "/api/messages", { text: "ghost", recipient: "nobody" });
		expect(empty.status).toBe(400);
		expect(unknown.status).toBe(404);

		await settle();
		expect(got("Mateo", "")).toHaveLength(0);
		expect(got("Aisha-tab2", "ghost")).toHaveLength(0);
	});
});

describe("group messages", () => {
	test("reach online members without the client joining anything", async () => {
		const res = await api("Aisha", "POST", `/api/groups/${GROUP_ID}/message`, {
			message: "raid time"
		});
		expect(res.status).toBe(201);

		await waitFor(() => got("Mateo", "raid time").length > 0, "Mateo to receive the group message");
		await settle();
		expect(got("Mateo", "raid time")[0]).toEqual({
			event: "group-message",
			msg: expect.objectContaining({ _id: res.body._id, sender: "Aisha", recipientGroup: GROUP_ID })
		});
		expect(got("Mei", "raid time")).toHaveLength(0); // not a member
	});

	test("a newly created group is live for its online members immediately", async () => {
		const created = await api("Mei", "POST", "/api/groups", {
			name: "Mei's Crew",
			userIds: [DEMO_USERS[1]._id.toString()] // Mateo
		});
		expect(created.status).toBe(201);

		const sent = await api("Mei", "POST", `/api/groups/${created.body._id}/message`, {
			message: "welcome to the crew"
		});
		expect(sent.status).toBe(201);

		await waitFor(() => got("Mateo", "welcome to the crew").length > 0, "Mateo to receive it");
		await settle();
		expect(got("Aisha-tab2", "welcome to the crew")).toHaveLength(0); // not a member
	});

	test("only friends can be added to a group", async () => {
		// Mei isn't Aisha's friend (yet)
		const res = await api("Aisha", "PUT", `/api/groups/${GROUP_ID}/add-user`, { userId: MEI_ID });
		expect(res.status).toBe(400);
		expect(res.body.message).toBe("You can only add your friends to a group");

		const created = await api("Aisha", "POST", "/api/groups", { name: "Nope", userIds: [MEI_ID] });
		expect(created.status).toBe(400);
	});

	test("a member added later receives live messages without reconnecting", async () => {
		const added = await api("Aisha", "PUT", `/api/groups/${GROUP_ID}/add-user`, {
			userId: KWAME_ID
		});
		expect(added.status).toBe(200);
		await waitFor(
			() => groupEvents("Kwame").some((e) => e.type === "added" && e.groupId === GROUP_ID),
			"Kwame to be told he was added"
		);

		await api("Mateo", "POST", `/api/groups/${GROUP_ID}/message`, { message: "hi Kwame" });
		await waitFor(() => got("Kwame", "hi Kwame").length > 0, "Kwame to receive it");
	});
});

describe("deleting a chat", () => {
	const groupTexts = async (user: string) =>
		(await api(user, "GET", `/api/groups/${GROUP_ID}/messages`)).body.map(
			(m: { text: string }) => m.text
		);

	test("deleting a group chat hides its history for that user only", async () => {
		expect(await groupTexts("Mateo")).toContain("Raid starts at 9");

		const res = await api("Mateo", "POST", `/api/groups/${GROUP_ID}/delete`);
		expect(res.status).toBe(200);

		expect(await groupTexts("Mateo")).toEqual([]);
		expect(await groupTexts("Aisha")).toContain("Raid starts at 9"); // others unaffected

		// Bob is still a member: new messages reach him and appear in his history
		await api("Aisha", "POST", `/api/groups/${GROUP_ID}/message`, { message: "after delete" });
		await waitFor(() => got("Mateo", "after delete").length > 0, "Mateo to receive the new message");
		expect(await groupTexts("Mateo")).toEqual(["after delete"]);
	});

	test("deleting a direct chat hides it for that user only", async () => {
		const texts = async (user: string) =>
			(await api(user, "GET", `/api/messages/${user}`)).body
				.filter((m: { recipient?: string }) => m.recipient)
				.map((m: { text: string }) => m.text);

		expect(await texts("Mei")).toContain("Aisha should never be able to read this");
		const res = await api("Mei", "POST", "/api/messages/delete", { recipient: "Mateo" });
		expect(res.status).toBe(200);

		expect(await texts("Mei")).not.toContain("Aisha should never be able to read this");
		expect(await texts("Mateo")).toContain("Aisha should never be able to read this");
	});
});

describe("friends-only messaging", () => {
	test("direct messages to someone who isn't your friend are refused and not delivered", async () => {
		const res = await api("Aisha", "POST", "/api/messages", { text: "hi stranger", recipient: "Priya" });
		expect(res.status).toBe(403);
		expect(res.body.message).toMatch(/only message friends/i);

		await settle();
		expect(got("Aisha-tab2", "hi stranger")).toHaveLength(0);
		const priyaHistory = await api("Priya", "GET", "/api/messages/Priya");
		expect(priyaHistory.body.map((m: { text: string }) => m.text)).not.toContain("hi stranger");
	});
});

describe("public profiles", () => {
	const profile = async (viewer: string, name: string) =>
		(await api(viewer, "GET", `/api/users/user/${name}`)).body;

	test("public profiles show details to everyone, but never email or phone", async () => {
		const kwame = await profile("Mei", "Kwame");
		expect(kwame.relationship).toBe("none");
		expect(kwame.details).toEqual({
			fullName: "Kwame Mensah",
			bio: expect.any(String),
			location: "Accra, Ghana"
		});
		expect(JSON.stringify(kwame)).not.toMatch(/@demo\.test|555-0100|password/);
	});

	test("Friends Only profiles hide details from non-friends", async () => {
		const meiForAisha = await profile("Aisha", "Mei"); // Mei has asked Aisha; not friends yet
		expect(meiForAisha.relationship).toBe("incoming");
		expect(meiForAisha.requestId).toEqual(expect.any(String));
		expect(meiForAisha.details).toBeNull();

		const meiForMateo = await profile("Mateo", "Mei"); // friends
		expect(meiForMateo.relationship).toBe("friends");
		expect(meiForMateo.details.fullName).toBe("Mei Chen");
	});

	test("Private profiles hide details even from friends, but not from yourself", async () => {
		expect((await profile("Mateo", "Priya")).details).toBeNull(); // Mateo and Priya are friends
		expect((await profile("Kwame", "Priya")).relationship).toBe("incoming");
		const self = await profile("Priya", "Priya");
		expect(self.relationship).toBe("self");
		expect(self.details.fullName).toBe("Priya Patel");
	});

	test("profiles require login and unknown names are a 404", async () => {
		expect((await fetch(`${baseUrl}/api/users/user/Kwame`)).status).toBe(401);
		expect((await api("Aisha", "GET", "/api/users/user/nobody")).status).toBe(404);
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
		const res = await api("Aisha", "GET", "/api/friends");
		expect(res.status).toBe(200);
		expect(names(res.body.friends)).toEqual(["Kwame", "Mateo"]);
		expect(res.body.incoming.map((r: { user: { displayName: string } }) => r.user.displayName)).toEqual([
			"Mei"
		]);
		expect(res.body.outgoing).toEqual([]);
		expect(Object.keys(res.body.friends[0]).sort()).toEqual(
			["_id", "displayName", "friendsSince", "profilePicture"].sort()
		);
		expect(JSON.stringify(res.body)).not.toMatch(/password|email|phone/);
	});

	test("accepting a request makes both users friends and notifies the sender live", async () => {
		const requestId = (await friendsOf("Aisha")).incoming[0].requestId;
		const res = await api("Aisha", "POST", `/api/friends/requests/${requestId}/accept`);
		expect(res.status).toBe(200);

		expect(names((await friendsOf("Aisha")).friends)).toEqual(["Kwame", "Mateo", "Mei"]);
		expect(names((await friendsOf("Mei")).friends)).toEqual(["Aisha", "Mateo"]);
		await waitFor(
			() => friendEvents("Mei").some((e) => e.type === "request-accepted" && e.user === "Aisha"),
			"Mei to be told Aisha accepted"
		);
	});

	test("sending a request notifies the recipient live, and only they can accept it", async () => {
		const res = await api("dave", "POST", "/api/friends/requests", { displayName: "AISHA" });
		expect(res.status).toBe(201);
		expect(res.body.status).toBe("pending");

		await waitFor(
			() => friendEvents("Aisha-tab2").some((e) => e.type === "request-received" && e.user === "dave"),
			"Aisha to be told about dave's request"
		);
		expect((await friendsOf("dave")).outgoing).toHaveLength(1);

		// Nobody else can accept it, and the sender can't accept their own request
		expect((await api("Mateo", "POST", `/api/friends/requests/${res.body.requestId}/accept`)).status).toBe(404);
		expect((await api("dave", "POST", `/api/friends/requests/${res.body.requestId}/accept`)).status).toBe(404);
	});

	test("invalid requests are rejected", async () => {
		const send = (user: string, displayName: unknown) =>
			api(user, "POST", "/api/friends/requests", { displayName });

		expect((await send("dave", "dave")).status).toBe(400); // yourself
		expect((await send("dave", "nobody")).status).toBe(404); // unknown user
		expect((await send("dave", "Aisha")).status).toBe(400); // already sent
		expect((await send("Aisha", "Mateo")).status).toBe(400); // already friends
		expect((await send("dave", { $ne: null })).status).toBe(400); // operator injection
		expect((await api("dave", "POST", "/api/friends/requests/not-an-id/accept")).status).toBe(400);
	});

	test("declining removes the request quietly", async () => {
		const requestId = (await friendsOf("Aisha")).incoming.find(
			(r: { user: { displayName: string } }) => r.user.displayName === "dave"
		).requestId;
		const res = await api("Aisha", "POST", `/api/friends/requests/${requestId}/decline`);
		expect(res.status).toBe(200);
		expect((await friendsOf("dave")).outgoing).toEqual([]);
		expect((await friendsOf("Aisha")).incoming).toEqual([]);
	});

	test("asking someone who already asked you accepts their request", async () => {
		await api("dave", "POST", "/api/friends/requests", { displayName: "Mateo" });
		const res = await api("Mateo", "POST", "/api/friends/requests", { displayName: "dave" });
		expect(res.status).toBe(200);
		expect(res.body.status).toBe("accepted");
		expect(names((await friendsOf("dave")).friends)).toEqual(["Mateo"]);
	});

	test("the sender can cancel a pending request, and nobody else can", async () => {
		const sent = await api("dave", "POST", "/api/friends/requests", { displayName: "Mei" });
		expect((await api("Mei", "DELETE", `/api/friends/requests/${sent.body.requestId}`)).status).toBe(404);
		expect((await api("dave", "DELETE", `/api/friends/requests/${sent.body.requestId}`)).status).toBe(200);
		expect((await friendsOf("Mei")).incoming).toEqual([]);
	});

	test("either friend can remove the friendship", async () => {
		expect((await api("Mateo", "DELETE", `/api/friends/${daveId}`)).status).toBe(200);
		expect(names((await friendsOf("dave")).friends)).toEqual([]);
		expect(names((await friendsOf("Mateo")).friends)).not.toContain("dave");
		// Removing someone who isn't your friend is a 404
		expect((await api("Mateo", "DELETE", `/api/friends/${daveId}`)).status).toBe(404);
	});

	test("friendships survive a rename", async () => {
		expect((await api("Mei", "PUT", "/api/users/profile", { displayName: "Meilin" })).status).toBe(200);
		expect(names((await friendsOf("Aisha")).friends)).toEqual(["Kwame", "Mateo", "Meilin"]);
	});
});

describe("group management", () => {
	let squadId: string;
	const details = async (user: string) => api(user, "GET", `/api/groups/${squadId}`);

	beforeAll(async () => {
		const created = await api("Aisha", "POST", "/api/groups", {
			name: "Squad",
			userIds: [DEMO_USERS[1]._id.toString(), KWAME_ID] // Mateo and Kwame, both Aisha's friends
		});
		expect(created.status).toBe(201);
		squadId = created.body._id;
	});

	test("the group page lists members and the owner, with public fields only", async () => {
		const res = await details("Mateo");
		expect(res.status).toBe(200);
		expect(res.body.ownerId).toBe(DEMO_USERS[0]._id.toString());
		expect(res.body.members.map((m: { displayName: string }) => m.displayName)).toEqual([
			"Aisha",
			"Kwame",
			"Mateo"
		]);
		expect(JSON.stringify(res.body)).not.toMatch(/@demo\.test|555-0100|password/);
	});

	test("only the owner can rename the group, and members are told live", async () => {
		expect((await api("Mateo", "PATCH", `/api/groups/${squadId}`, { name: "Hijack" })).status).toBe(403);

		const renamed = await api("Aisha", "PATCH", `/api/groups/${squadId}`, { name: "Squad Goals" });
		expect(renamed.status).toBe(200);
		expect(renamed.body.name).toBe("Squad Goals");
		await waitFor(
			() => groupEvents("Mateo").some((e) => e.type === "updated" && e.groupId === squadId),
			"Mateo to be told about the rename"
		);

		expect((await api("Aisha", "PATCH", `/api/groups/${squadId}`, { name: "x".repeat(51) })).status).toBe(400);
	});

	test("only the owner can remove members; a removed member loses access immediately", async () => {
		expect((await api("Mateo", "DELETE", `/api/groups/${squadId}/members/${KWAME_ID}`)).status).toBe(403);
		expect(
			(await api("Aisha", "DELETE", `/api/groups/${squadId}/members/${DEMO_USERS[0]._id}`)).status
		).toBe(400); // owners leave instead of removing themselves

		const removed = await api("Aisha", "DELETE", `/api/groups/${squadId}/members/${KWAME_ID}`);
		expect(removed.status).toBe(200);
		await waitFor(
			() => groupEvents("Kwame").some((e) => e.type === "removed" && e.groupId === squadId),
			"Kwame to be told he was removed"
		);
		expect((await details("Kwame")).status).toBe(404);

		// His open connection no longer receives the group's messages
		await api("Mateo", "POST", `/api/groups/${squadId}/message`, { message: "after removal" });
		await waitFor(() => got("Mateo", "after removal").length > 0, "Mateo to receive it");
		await settle();
		expect(got("Kwame", "after removal")).toHaveLength(0);
	});

	test("when the owner leaves, ownership passes on; when the last member leaves, the group is deleted", async () => {
		expect((await api("Aisha", "POST", `/api/groups/${squadId}/leave`)).status).toBe(200);
		expect((await details("Aisha")).status).toBe(404);
		const afterOwnerLeft = await details("Mateo");
		expect(afterOwnerLeft.body.ownerId).toBe(DEMO_USERS[1]._id.toString());
		expect((await api("Mateo", "PATCH", `/api/groups/${squadId}`, { name: "Mateo's" })).status).toBe(200);

		const last = await api("Mateo", "POST", `/api/groups/${squadId}/leave`);
		expect(last.body).toEqual({ status: "left", deleted: true });
		expect((await details("Mateo")).status).toBe(404);
		expect(await Message.countDocuments({ recipientGroup: squadId })).toBe(0);
	});
});

describe("password reset", () => {
	const resetLink = (to: string) => {
		const mail = [...outbox].reverse().find((m) => m.to === to);
		return mail?.text.match(/\/reset-password\/([a-f0-9]{64})/)?.[1];
	};
	const post = (path: string, body: unknown) =>
		fetch(`${baseUrl}${path}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body)
		});

	test("asking for a reset gives the same answer whether or not the account exists", async () => {
		const before = outbox.length;
		const unknown = await post("/api/users/forgot-password", { email: "nobody@demo.test" });
		const known = await post("/api/users/forgot-password", { email: "kwame@demo.test" });

		expect(unknown.status).toBe(200);
		expect(known.status).toBe(200);
		expect(await unknown.json()).toEqual(await known.json());
		expect(outbox.length).toBe(before + 1); // only the real account got an email
		expect(resetLink("kwame@demo.test")).toEqual(expect.any(String));

		// Only a hash of the token is stored
		const stored = await User.findOne({ email: "kwame@demo.test" }).select("+passwordResetTokenHash");
		expect(stored!.passwordResetTokenHash).not.toBe(resetLink("kwame@demo.test"));
	});

	test("the reset link sets a new password once, and signs out existing sessions", async () => {
		const token = resetLink("kwame@demo.test")!;
		const oldCookie = cookies.Kwame;
		expect((await api("Kwame", "GET", "/api/friends")).status).toBe(200);

		expect((await post("/api/users/reset-password", { token, password: "short" })).status).toBe(400);
		expect((await post("/api/users/reset-password", { token: "0".repeat(64), password: "newpassword1" })).status).toBe(400);

		const reset = await post("/api/users/reset-password", { token, password: "newpassword1" });
		expect(reset.status).toBe(200);
		expect((await post("/api/users/reset-password", { token, password: "another123" })).status).toBe(400); // single use

		// The session from before the reset no longer works
		cookies.Kwame = oldCookie;
		expect((await api("Kwame", "GET", "/api/friends")).status).toBe(401);

		// The old password is rejected and the new one works
		expect((await post("/api/users/auth", { email: "kwame@demo.test", password: DEMO_PASSWORD })).status).toBe(401);
		const login = await post("/api/users/auth", { email: "kwame@demo.test", password: "newpassword1" });
		expect(login.status).toBe(201);
		cookies.Kwame = login.headers.get("set-cookie")!.split(";")[0];
		expect((await api("Kwame", "GET", "/api/friends")).status).toBe(200);
	});

	test("expired reset links are rejected", async () => {
		await post("/api/users/forgot-password", { email: "priya@demo.test" });
		const token = resetLink("priya@demo.test")!;
		await User.updateOne({ email: "priya@demo.test" }, { passwordResetExpires: new Date(Date.now() - 1000) });

		const res = await post("/api/users/reset-password", { token, password: "newpassword1" });
		expect(res.status).toBe(400);
		expect(((await res.json()) as { message: string }).message).toMatch(/expired/);
	});
});
