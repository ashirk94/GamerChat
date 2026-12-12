import { createServer, type Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";
import { io as ioClient, type Socket as ClientSocket } from "socket.io-client";
import { attachSocketServer, parseCookies, type ChatServer } from "../socket.js";
import User from "../models/UserModel.js";
import Group from "../models/GroupModel.js";

process.env.JWT_SECRET = "test-secret";

const ALICE = { _id: "aaaaaaaaaaaaaaaaaaaaaaaa", displayName: "alice" };
const BOB = { _id: "bbbbbbbbbbbbbbbbbbbbbbbb", displayName: "bob" };
const MALLORY = { _id: "cccccccccccccccccccccccc", displayName: "mallory" };
const GROUP_ID = "dddddddddddddddddddddddd"; // members: alice, bob

jest.mock("../models/UserModel.js", () => ({
	__esModule: true,
	default: { findById: jest.fn() }
}));

jest.mock("../models/GroupModel.js", () => ({
	__esModule: true,
	default: { find: jest.fn() }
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
	jest.mocked(Group.find).mockImplementation(((filter: { users: { toString(): string } }) =>
		Promise.resolve(
			[ALICE._id, BOB._id].includes(filter.users.toString())
				? [{ _id: { toString: () => GROUP_ID } }]
				: []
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

describe("rooms", () => {
	test("sockets automatically join their own room and their groups' rooms", async () => {
		await connected(ALICE);
		await connected(MALLORY);
		await tick();

		const rooms = (await io.fetchSockets()).map((s) => ({
			user: s.data.displayName,
			rooms: [...s.rooms].filter((r) => r !== s.id).sort()
		}));
		expect(rooms).toEqual(
			expect.arrayContaining([
				{ user: "alice", rooms: [`group:${GROUP_ID}`, `user:${ALICE._id}`] },
				{ user: "mallory", rooms: [`user:${MALLORY._id}`] }
			])
		);
	});

	test("messages emitted by clients are ignored (sending goes through the API)", async () => {
		const alice = await connected(ALICE);
		const bob = await connected(BOB);
		const bobReceived = jest.fn();
		bob.on("chat-message", bobReceived);
		bob.on("group-message", bobReceived);

		alice.emit("chat-message", { text: "spoof", recipient: "bob", sender: "carol" });
		alice.emit("group-message", { text: "spoof" }, GROUP_ID);
		alice.emit("join-group", "eeeeeeeeeeeeeeeeeeeeeeee");
		await tick(300);

		expect(bobReceived).not.toHaveBeenCalled();
	});
});
