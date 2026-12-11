import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import { attachSocketServer, parseCookies, type ChatServer } from "../socket.js";
import User, { findUserByDisplayName } from "../models/UserModel.js";
import Group from "../models/GroupModel.js";

process.env.JWT_SECRET = "test-secret";

const ALICE = { _id: "aaaaaaaaaaaaaaaaaaaaaaaa", displayName: "alice" };
const ALICE_ORIGINAL_NAME = ALICE.displayName;
const BOB = { _id: "bbbbbbbbbbbbbbbbbbbbbbbb", displayName: "bob" };
const MALLORY = { _id: "cccccccccccccccccccccccc", displayName: "mallory" };
const GROUP_ID = "dddddddddddddddddddddddd"; // members: alice, bob

jest.mock("../models/UserModel.js", () => ({
	__esModule: true,
	default: { findById: jest.fn() },
	findUserByDisplayName: jest.fn()
}));

jest.mock("../models/GroupModel.js", () => ({
	__esModule: true,
	default: { exists: jest.fn() }
}));

let httpServer: HttpServer;
let io: ChatServer;
let url: string;
const clients: ClientSocket[] = [];

const tokenFor = (user: { _id: string }) => jwt.sign({ id: user._id }, "test-secret");

function connect(cookie?: string): ClientSocket {
	const socket = ioClient(url, {
		transports: ["websocket"],
		reconnection: false,
		forceNew: true,
		extraHeaders: cookie ? { cookie } : {}
	});
	clients.push(socket);
	return socket;
}

function connected(user: { _id: string }): Promise<ClientSocket> {
	const socket = connect(`jwt=${tokenFor(user)}`);
	return new Promise((resolve, reject) => {
		socket.once("connect", () => resolve(socket));
		socket.once("connect_error", reject);
	});
}

const nextEvent = <T>(socket: ClientSocket, event: string) =>
	new Promise<T>((resolve) => socket.once(event, resolve));

const tick = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

beforeAll((done) => {
	jest.mocked(User.findById).mockImplementation(((id: string) =>
		Promise.resolve(
			[ALICE, BOB, MALLORY].find((u) => u._id === id) ?? null
		)) as never);
	jest.mocked(Group.exists).mockImplementation(((filter: {
		_id: string;
		users: string;
	}) =>
		Promise.resolve(
			filter._id === GROUP_ID && [ALICE._id, BOB._id].includes(filter.users)
				? { _id: GROUP_ID }
				: null
		)) as never);

	jest.mocked(findUserByDisplayName).mockImplementation(((name: string) =>
		Promise.resolve(
			[ALICE, BOB, MALLORY].find(
				(u) => u.displayName.toLowerCase() === name.toLowerCase()
			) ?? null
		)) as never);

	httpServer = createServer();
	io = attachSocketServer(httpServer, []);
	httpServer.listen(0, () => {
		url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
		done();
	});
});

afterEach(() => {
	clients.splice(0).forEach((socket) => socket.disconnect());
	ALICE.displayName = ALICE_ORIGINAL_NAME;
});

afterAll((done) => {
	io.close();
	httpServer.close(() => done());
});

describe("parseCookies", () => {
	test("parses and decodes cookie headers", () => {
		expect(parseCookies("a=1; jwt=x%2Ey; b")).toEqual({ a: "1", jwt: "x.y" });
		expect(parseCookies(undefined)).toEqual({});
	});
});

describe("socket authentication", () => {
	test("rejects connections without a token", async () => {
		const socket = connect();
		const error = await nextEvent<Error>(socket, "connect_error");
		expect(error.message).toBe("Not authorized");
	});

	test("rejects connections with an invalid token", async () => {
		const socket = connect(`jwt=${jwt.sign({ id: ALICE._id }, "wrong-secret")}`);
		const error = await nextEvent<Error>(socket, "connect_error");
		expect(error.message).toBe("Not authorized");
	});

	test("accepts connections with a valid token", async () => {
		const socket = await connected(ALICE);
		expect(socket.connected).toBe(true);
	});
});

describe("direct messages", () => {
	test("sender is taken from the authenticated socket and only the recipient receives it", async () => {
		const alice = await connected(ALICE);
		const bob = await connected(BOB);
		const mallory = await connected(MALLORY);

		const malloryReceived = jest.fn();
		mallory.on("chat-message", malloryReceived);

		const bobReceives = nextEvent<Record<string, unknown>>(bob, "chat-message");
		alice.emit("chat-message", {
			text: "hello",
			recipient: "bob",
			sender: "mallory", // spoof attempt
			user: MALLORY._id
		});

		const msg = await bobReceives;
		expect(msg).toMatchObject({
			text: "hello",
			sender: "alice",
			user: ALICE._id,
			recipient: "bob"
		});

		await tick();
		expect(malloryReceived).not.toHaveBeenCalled();
	});
});

describe("group messages", () => {
	test("members can join and message; non-members can neither listen nor post", async () => {
		const alice = await connected(ALICE);
		const bob = await connected(BOB);
		const mallory = await connected(MALLORY);

		const malloryReceived = jest.fn();
		mallory.on("group-message", malloryReceived);
		const bobReceived = jest.fn();
		bob.on("group-message", bobReceived);

		alice.emit("join-group", GROUP_ID);
		bob.emit("join-group", GROUP_ID);
		mallory.emit("join-group", GROUP_ID); // not a member: must be ignored
		mallory.emit("join-group", "not-an-object-id");
		await tick();

		// A non-member's post is dropped
		mallory.emit("group-message", { text: "spam" }, GROUP_ID);
		await tick();
		expect(bobReceived).not.toHaveBeenCalled();

		// A member's post reaches members, with the real sender
		const bobReceives = nextEvent<Record<string, unknown>>(bob, "group-message");
		alice.emit("group-message", { text: "hi team", sender: "bob" }, GROUP_ID);
		expect(await bobReceives).toMatchObject({
			text: "hi team",
			sender: "alice",
			group: GROUP_ID
		});

		await tick();
		expect(malloryReceived).not.toHaveBeenCalled();
	});
});

describe("renames", () => {
	test("delivery follows the user id, and the sender name is always current", async () => {
		const alice = await connected(ALICE);
		const bob = await connected(BOB);

		// Alice renames herself while connected
		ALICE.displayName = "alicia";

		const aliceReceived = jest.fn();
		alice.on("chat-message", aliceReceived);

		// Messages to the old name no longer reach her
		bob.emit("chat-message", { text: "to old name", recipient: "alice" });
		await tick();
		expect(aliceReceived).not.toHaveBeenCalled();

		// Messages to the new name do, without reconnecting
		const aliceReceives = nextEvent<Record<string, unknown>>(alice, "chat-message");
		bob.emit("chat-message", { text: "to new name", recipient: "ALICIA" });
		expect(await aliceReceives).toMatchObject({
			text: "to new name",
			sender: "bob",
			recipient: "alicia"
		});

		// And her outgoing messages carry the new name
		// (bob also gets echoes of his own messages, so wait for this specific one)
		const bobReceives = new Promise<Record<string, unknown>>((resolve) => {
			bob.on("chat-message", (msg: Record<string, unknown>) => {
				if (msg.text === "hi") resolve(msg);
			});
		});
		alice.emit("chat-message", { text: "hi", recipient: "bob" });
		expect(await bobReceives).toMatchObject({ sender: "alicia" });
	});
});
