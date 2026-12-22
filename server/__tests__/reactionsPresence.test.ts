/**
 * Message reactions, replies, online status, and typing indicators, against a real
 * (in-memory) MongoDB and real Socket.IO connections.
 */
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { io as ioClient, type Socket } from "socket.io-client";
import { createChatApp, type ChatApp } from "../app.js";
import { seedDemoData, DEMO_GROUP, DEMO_PASSWORD, DEMO_USERS } from "../demo/seed.js";
import Message from "../models/MessageModel.js";

process.env.JWT_SECRET = "reactions-test-secret";

let mongo: MongoMemoryServer;
let chat: ChatApp;
let baseUrl: string;
const cookies: Record<string, string> = {};
const sockets: Socket[] = [];
const [AISHA, MATEO, MEI, , KWAME] = DEMO_USERS;
const GROUP_ID = DEMO_GROUP._id.toString();

async function api(as: string, method: string, path: string, body?: unknown) {
	const res = await fetch(`${baseUrl}/api${path}`, {
		method,
		headers: { "Content-Type": "application/json", Cookie: cookies[as] },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return { status: res.status, body: (await res.json()) as any };
}

/** Connects a socket as `name`, collecting events of the given kinds. */
async function connect(name: string, events: string[]) {
	const socket = ioClient(baseUrl, { transports: ["websocket"], extraHeaders: { cookie: cookies[name] }, forceNew: true });
	sockets.push(socket);
	const log: { event: string; data: any }[] = [];
	for (const event of events) socket.on(event, (data) => log.push({ event, data }));
	await new Promise<void>((resolve, reject) => {
		socket.once("connect", () => resolve());
		socket.once("connect_error", reject);
	});
	return { socket, log };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 250));
const received = (log: { event: string; data: any }[], event: string) => log.filter((e) => e.event === event).map((e) => e.data);

beforeAll(async () => {
	mongo = await MongoMemoryServer.create();
	await mongoose.connect(mongo.getUri("reactions-test"));
	await seedDemoData();
	chat = createChatApp();
	await new Promise<void>((resolve) => chat.httpServer.listen(0, resolve));
	baseUrl = `http://localhost:${(chat.httpServer.address() as AddressInfo).port}`;
	for (const user of DEMO_USERS) {
		const res = await fetch(`${baseUrl}/api/users/auth`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ email: user.email, password: DEMO_PASSWORD })
		});
		cookies[user.displayName.toLowerCase()] = res.headers.get("set-cookie")!.split(";")[0];
	}
});

afterEach(async () => {
	sockets.splice(0).forEach((socket) => socket.disconnect());
	await settle();
});

afterAll(async () => {
	chat.io.close();
	await new Promise((resolve) => chat.httpServer.close(resolve));
	await mongoose.disconnect();
	await mongo.stop();
});

const EVENTS = ["message-updated", "typing", "presence-snapshot", "presence-updated", "chat-message", "group-message"];

describe("replies", () => {
	test("a direct reply stores a preview of the quoted message and is delivered live", async () => {
		const original = await Message.findOne({ sender: "Karim", recipient: "Camila" });
		const camila = await connect("camila", EVENTS);

		const res = await api("karim", "POST", "/messages", {
			text: "Eight works",
			recipient: "Camila",
			replyTo: original!._id.toString()
		});
		expect(res.status).toBe(201);
		expect(res.body.replyTo).toBe(original!._id.toString());
		expect(res.body.replyPreview).toEqual({ sender: "Karim", text: "Hey Camila, you on tonight?" });

		await settle();
		expect(received(camila.log, "chat-message")[0].replyPreview.sender).toBe("Karim");
	});

	test("you can't reply to a message from another conversation", async () => {
		const private_ = await Message.findOne({ sender: "Jiwoo", recipient: "Camila" });
		const res = await api("karim", "POST", "/messages", {
			text: "sneaky",
			recipient: "Camila",
			replyTo: private_!._id.toString()
		});
		expect(res.status).toBe(404);
		expect((await api("karim", "POST", "/messages", { text: "x", recipient: "Camila", replyTo: "nope" })).status).toBe(400);
	});

	test("group replies must quote a message from the same group", async () => {
		const groupMsg = await Message.findOne({ recipientGroup: GROUP_ID });
		const ok = await api("camila", "POST", `/groups/${GROUP_ID}/message`, { message: "On it", replyTo: groupMsg!._id.toString() });
		expect(ok.status).toBe(201);
		expect(ok.body.replyPreview.sender).toBe(groupMsg!.sender);

		const direct = await Message.findOne({ sender: "Karim", recipient: "Camila" });
		const bad = await api("camila", "POST", `/groups/${GROUP_ID}/message`, { message: "x", replyTo: direct!._id.toString() });
		expect(bad.status).toBe(404);
	});
});

describe("reactions", () => {
	test("toggling adds then removes a reaction, and both people see the update live", async () => {
		const msg = await Message.findOne({ sender: "Camila", recipient: "Karim" });
		const id = msg!._id.toString();
		const karim = await connect("karim", EVENTS);
		const camila = await connect("camila", EVENTS);

		const added = await api("karim", "PUT", `/messages/${id}/reactions`, { emoji: "🔥" });
		expect(added.status).toBe(200);
		expect(added.body.reactions).toEqual([{ emoji: "🔥", user: AISHA._id.toString() }]);

		await settle();
		for (const who of [karim, camila]) {
			expect(received(who.log, "message-updated")[0].reactions).toHaveLength(1);
		}

		const removed = await api("karim", "PUT", `/messages/${id}/reactions`, { emoji: "🔥" });
		expect(removed.body.reactions).toEqual([]);
	});

	test("rejects unknown emoji and messages you can't see", async () => {
		const secret = await Message.findOne({ sender: "Jiwoo", recipient: "Camila" });
		const id = secret!._id.toString();
		expect((await api("karim", "PUT", `/messages/${id}/reactions`, { emoji: "🔥" })).status).toBe(404);

		const mine = await Message.findOne({ sender: "Karim", recipient: "Camila" });
		expect((await api("karim", "PUT", `/messages/${mine!._id}/reactions`, { emoji: "💩" })).status).toBe(400);
		expect((await api("karim", "PUT", `/messages/${mine!._id}/reactions`, { emoji: { $ne: 1 } })).status).toBe(400);
		expect((await api("karim", "PUT", "/messages/not-an-id/reactions", { emoji: "🔥" })).status).toBe(400);
	});

	test("group reactions reach members only, and non-members can't react", async () => {
		const msg = await Message.findOne({ recipientGroup: GROUP_ID });
		const id = msg!._id.toString();
		const camila = await connect("camila", EVENTS);
		const jiwoo = await connect("jiwoo", EVENTS);

		expect((await api("jiwoo", "PUT", `/messages/${id}/reactions`, { emoji: "👍" })).status).toBe(404);
		expect((await api("camila", "PUT", `/messages/${id}/reactions`, { emoji: "👍" })).status).toBe(200);

		await settle();
		expect(received(camila.log, "message-updated")).toHaveLength(1);
		expect(received(jiwoo.log, "message-updated")).toHaveLength(0);
	});
});

describe("presence", () => {
	test("friends see you come online and go offline, once per person not per tab", async () => {
		const camila = await connect("camila", EVENTS);
		await settle();

		const aisha1 = await connect("karim", EVENTS);
		const aisha2 = await connect("karim", EVENTS);
		await settle();
		const online = received(camila.log, "presence-updated").filter((e) => e.userId === AISHA._id.toString());
		expect(online).toEqual([{ userId: AISHA._id.toString(), online: true }]);

		aisha1.socket.disconnect();
		await settle();
		expect(received(camila.log, "presence-updated").filter((e) => !e.online)).toHaveLength(0); // still has a tab open

		aisha2.socket.disconnect();
		await settle();
		expect(received(camila.log, "presence-updated").filter((e) => !e.online)).toEqual([
			{ userId: AISHA._id.toString(), online: false }
		]);
	});

	test("you get a snapshot of which friends are online, and non-friends are never included", async () => {
		await connect("camila", EVENTS);
		await connect("imani", EVENTS);
		await connect("jiwoo", EVENTS);
		await settle();

		const karim = await connect("karim", EVENTS);
		await settle();
		const snapshot = received(karim.log, "presence-snapshot")[0] as string[];
		expect([...snapshot].sort()).toEqual([MATEO._id.toString(), KWAME._id.toString()].sort());
		expect(snapshot).not.toContain(MEI._id.toString()); // Jiwoo isn't Karim's friend

		karim.socket.emit("presence-request");
		await settle();
		expect(received(karim.log, "presence-snapshot")).toHaveLength(2);
	});
});

describe("typing", () => {
	test("a typing signal reaches the friend you're typing to, and nobody else", async () => {
		const karim = await connect("karim", EVENTS);
		const camila = await connect("camila", EVENTS);
		const imani = await connect("imani", EVENTS);

		karim.socket.emit("typing", { conversation: { type: "direct", displayName: "Camila" }, typing: true });
		await settle();
		expect(received(camila.log, "typing")).toEqual([
			{ userId: AISHA._id.toString(), displayName: "Karim", typing: true }
		]);
		expect(received(imani.log, "typing")).toHaveLength(0);
		expect(received(karim.log, "typing")).toHaveLength(0);
	});

	test("typing to a non-friend is dropped", async () => {
		const karim = await connect("karim", EVENTS);
		const jiwoo = await connect("jiwoo", EVENTS);
		karim.socket.emit("typing", { conversation: { type: "direct", displayName: "Jiwoo" }, typing: true });
		await settle();
		expect(received(jiwoo.log, "typing")).toHaveLength(0);
	});

	test("group typing reaches the other members, but only if you're a member", async () => {
		const karim = await connect("karim", EVENTS);
		const camila = await connect("camila", EVENTS);
		const jiwoo = await connect("jiwoo", EVENTS);

		karim.socket.emit("typing", { conversation: { type: "group", groupId: GROUP_ID }, typing: true });
		await settle();
		expect(received(camila.log, "typing")).toEqual([
			{ userId: AISHA._id.toString(), displayName: "Karim", typing: true, groupId: GROUP_ID }
		]);
		expect(received(karim.log, "typing")).toHaveLength(0);

		jiwoo.socket.emit("typing", { conversation: { type: "group", groupId: GROUP_ID }, typing: true });
		await settle();
		expect(received(camila.log, "typing")).toHaveLength(1);
	});

	test("malformed signals are ignored without crashing the connection", async () => {
		const karim = await connect("karim", EVENTS);
		const camila = await connect("camila", EVENTS);
		for (const payload of [null, "x", 5, {}, { typing: "yes" }, { typing: true, conversation: { type: "direct", displayName: { $ne: 1 } } }]) {
			karim.socket.emit("typing", payload);
			await new Promise((resolve) => setTimeout(resolve, 320));
		}
		expect(received(camila.log, "typing")).toHaveLength(0);
		expect(karim.socket.connected).toBe(true);
	});
});
