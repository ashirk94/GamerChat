import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import messageRoutes from "../routes/MessageRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import User, { findUserByDisplayName } from "../models/UserModel.js";
import Message from "../models/MessageModel.js";
import { areFriends } from "../utils/friends.js";

process.env.JWT_SECRET = "test-secret";

const ALICE = { _id: "aaaaaaaaaaaaaaaaaaaaaaaa", displayName: "alice" };
const BOB = { _id: "bbbbbbbbbbbbbbbbbbbbbbbb", displayName: "bob" };

jest.mock("../models/UserModel.js", () => ({
	__esModule: true,
	default: { findById: jest.fn() },
	findUserByDisplayName: jest.fn()
}));

jest.mock("../utils/friends.js", () => ({ areFriends: jest.fn() }));

jest.mock("../models/MessageModel.js", () => {
	const MockMessage = jest.fn().mockImplementation((doc: object) => ({
		save: jest.fn().mockResolvedValue({ _id: "msg1", ...doc })
	}));
	Object.assign(MockMessage, {
		find: jest.fn(),
		deleteMany: jest.fn(),
		updateMany: jest.fn()
	});
	return { __esModule: true, default: MockMessage };
});

const MessageMock = Message as unknown as jest.Mock & {
	find: jest.Mock;
	deleteMany: jest.Mock;
	updateMany: jest.Mock;
};

const authCookie = (user: { _id: string }) =>
	`jwt=${jwt.sign({ id: user._id }, "test-secret")}`;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/messages", messageRoutes);
app.use(notFound);
app.use(errorHandler);

beforeEach(() => {
	jest.clearAllMocks();
	jest.spyOn(console, "error").mockImplementation(() => {});
	jest.mocked(User.findById).mockImplementation(((id: string) =>
		Promise.resolve([ALICE, BOB].find((u) => u._id === id) ?? null)) as never);
	jest.mocked(areFriends).mockResolvedValue(true); // alice and bob are friends
	jest.mocked(findUserByDisplayName).mockImplementation(((name: string) =>
		Promise.resolve(
			[ALICE, BOB].find((u) => u.displayName === name.toLowerCase()) ?? null
		)) as never);
	MessageMock.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });
	MessageMock.deleteMany.mockResolvedValue({});
	MessageMock.updateMany.mockResolvedValue({});
});

describe("message routes use the authenticated user, not client input", () => {
	test("requires authentication", async () => {
		const res = await request(app).get("/api/messages/alice");
		expect(res.status).toBe(401);
	});

	test("a user can read their own messages", async () => {
		const res = await request(app)
			.get("/api/messages/alice")
			.set("Cookie", authCookie(ALICE));
		expect(res.status).toBe(200);
		expect(MessageMock.find).toHaveBeenCalledWith(
			expect.objectContaining({
				$or: [{ sender: "alice" }, { recipient: "alice" }]
			})
		);
	});

	test("a user cannot read another user's messages", async () => {
		const res = await request(app)
			.get("/api/messages/bob")
			.set("Cookie", authCookie(ALICE));
		expect(res.status).toBe(403);
		expect(MessageMock.find).not.toHaveBeenCalled();
	});

	test("saving a message ignores a spoofed sender and user id", async () => {
		const res = await request(app)
			.post("/api/messages")
			.set("Cookie", authCookie(ALICE))
			.send({ text: "hi", recipient: "bob", sender: "bob", user: BOB._id });
		expect(res.status).toBe(201);
		expect(MessageMock).toHaveBeenCalledWith({
			user: ALICE._id,
			sender: "alice",
			recipient: "bob",
			text: "hi",
			seen: false
		});
	});

	test("messages to someone who isn't a friend are refused and not saved", async () => {
		jest.mocked(areFriends).mockResolvedValue(false);
		const res = await request(app)
			.post("/api/messages")
			.set("Cookie", authCookie(ALICE))
			.send({ text: "hi", recipient: "bob" });
		expect(res.status).toBe(403);
		expect(res.body.message).toMatch(/only message friends/);
		expect(MessageMock).not.toHaveBeenCalled();
	});

	test("messages to unknown users are rejected and not saved", async () => {
		const res = await request(app)
			.post("/api/messages")
			.set("Cookie", authCookie(ALICE))
			.send({ text: "hi", recipient: "nobody" });
		expect(res.status).toBe(404);
		expect(MessageMock).not.toHaveBeenCalled();
	});

	test("the recipient's canonical display name is stored", async () => {
		const res = await request(app)
			.post("/api/messages")
			.set("Cookie", authCookie(ALICE))
			.send({ text: "hi", recipient: "BOB" });
		expect(res.status).toBe(201);
		expect(MessageMock).toHaveBeenCalledWith(expect.objectContaining({ recipient: "bob" }));
	});

	test("clearing only targets the caller's own conversation", async () => {
		const res = await request(app)
			.post("/api/messages/clear")
			.set("Cookie", authCookie(ALICE))
			.send({ displayName: "bob", recipient: "carol" });
		expect(res.status).toBe(200);
		expect(MessageMock.deleteMany).toHaveBeenCalledWith({
			$or: [
				{ sender: "alice", recipient: "carol" },
				{ sender: "carol", recipient: "alice" }
			]
		});
	});

	test("query operators are rejected (no mass delete via NoSQL injection)", async () => {
		const res = await request(app)
			.post("/api/messages/clear")
			.set("Cookie", authCookie(ALICE))
			.send({ displayName: { $ne: null }, recipient: { $ne: null } });
		expect(res.status).toBe(400);
		expect(MessageMock.deleteMany).not.toHaveBeenCalled();
	});

	test("deleting hides the conversation for the caller only", async () => {
		const res = await request(app)
			.post("/api/messages/delete")
			.set("Cookie", authCookie(ALICE))
			.send({ displayName: "bob", recipient: "carol" });
		expect(res.status).toBe(200);
		expect(MessageMock.updateMany).toHaveBeenCalledWith(
			expect.anything(),
			{ $addToSet: { deletedBy: "alice" } }
		);
	});

	test("marking seen only affects messages sent to the caller", async () => {
		const res = await request(app)
			.post("/api/messages/seen")
			.set("Cookie", authCookie(ALICE))
			.send({ user: "bob", recipient: "carol" });
		expect(res.status).toBe(200);
		expect(MessageMock.updateMany).toHaveBeenCalledWith(
			{ sender: "carol", recipient: "alice", seen: false },
			{ seen: true }
		);
	});
});
