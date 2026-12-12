import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import userRoutes from "../routes/UserRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import User, { findUserByDisplayName } from "../models/UserModel.js";
import Message from "../models/MessageModel.js";

process.env.JWT_SECRET = "test-secret";

jest.mock("../models/UserModel.js", () => ({
	__esModule: true,
	default: { findById: jest.fn(), findOne: jest.fn(), find: jest.fn() },
	findUserByDisplayName: jest.fn()
}));

jest.mock("../models/FriendshipModel.js", () => ({
	__esModule: true,
	default: { findOne: jest.fn().mockResolvedValue(null) },
	pairKeyFor: (a: unknown, b: unknown) => [String(a), String(b)].sort().join(":")
}));

jest.mock("../models/MessageModel.js", () => ({
	__esModule: true,
	default: { updateMany: jest.fn() }
}));

interface FakeUser {
	_id: mongoose.Types.ObjectId;
	displayName: string;
	email: string;
	password: string;
	phone: string;
	profilePicture?: { data: Buffer; contentType: string };
	save: jest.Mock;
}

function fakeUser(displayName: string, email: string): FakeUser {
	const user: FakeUser = {
		_id: new mongoose.Types.ObjectId(),
		displayName,
		email,
		password: "$2a$10$hashhashhash",
		phone: "555-0100",
		save: jest.fn(() => Promise.resolve(user))
	};
	return user;
}

let alice: FakeUser;
let bob: FakeUser;

const authCookie = (user: FakeUser) =>
	`jwt=${jwt.sign({ id: user._id.toString() }, "test-secret")}`;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/users", userRoutes);
app.use(notFound);
app.use(errorHandler);

beforeEach(() => {
	jest.clearAllMocks();
	jest.spyOn(console, "error").mockImplementation(() => {});

	alice = fakeUser("alice", "alice@example.com");
	bob = fakeUser("bob", "bob@example.com");
	bob.profilePicture = { data: Buffer.from("png-bytes"), contentType: "image/png" };
	const users = () => [alice, bob];

	jest.mocked(User.findById).mockImplementation(((id: unknown) =>
		Promise.resolve(users().find((u) => u._id.equals(String(id))) ?? null)) as never);
	jest.mocked(User.findOne).mockImplementation(((filter: { email?: string }) =>
		Promise.resolve(users().find((u) => u.email === filter.email) ?? null)) as never);
	jest.mocked(User.find).mockResolvedValue(users() as never);
	jest.mocked(findUserByDisplayName).mockImplementation(((name: string) =>
		Promise.resolve(
			users().find((u) => u.displayName.toLowerCase() === name.toLowerCase()) ?? null
		)) as never);
	jest.mocked(Message.updateMany).mockResolvedValue({} as never);
});

describe("user lookups do not leak private data", () => {
	test("looking up a user requires authentication", async () => {
		const res = await request(app).get("/api/users/user/bob");
		expect(res.status).toBe(401);
	});

	test("a user lookup never includes private fields", async () => {
		const res = await request(app)
			.get("/api/users/user/bob")
			.set("Cookie", authCookie(alice));
		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			_id: bob._id.toString(),
			displayName: "bob",
			relationship: "none",
			profilePicture: {
				data: Buffer.from("png-bytes").toString("base64"),
				contentType: "image/png"
			}
		});
		expect(JSON.stringify(res.body)).not.toMatch(/password|hash|email|phone|example\.com|555-0100/);
	});

	test("the user directory returns only ids and display names", async () => {
		const res = await request(app).get("/api/users").set("Cookie", authCookie(alice));
		expect(res.status).toBe(200);
		expect(res.body).toEqual([
			{ _id: alice._id.toString(), displayName: "alice" },
			{ _id: bob._id.toString(), displayName: "bob" }
		]);
		expect(JSON.stringify(res.body)).not.toMatch(/password|hash|email|phone/);
	});
});

describe("display names are unique identities", () => {
	test("registering a taken display name (any case) is rejected", async () => {
		const res = await request(app)
			.post("/api/users")
			.send({ displayName: "BOB", email: "new@example.com", password: "pw" });
		expect(res.status).toBe(400);
		expect(res.body.message).toBe("Display name is already taken");
	});

	test("renaming to another user's display name is rejected", async () => {
		const res = await request(app)
			.put("/api/users/profile")
			.set("Cookie", authCookie(alice))
			.send({ displayName: "Bob" });
		expect(res.status).toBe(400);
		expect(alice.save).not.toHaveBeenCalled();
		expect(Message.updateMany).not.toHaveBeenCalled();
	});

	test("renaming moves the user's message history to the new name", async () => {
		const res = await request(app)
			.put("/api/users/profile")
			.set("Cookie", authCookie(alice))
			.send({ displayName: "alicia" });
		expect(res.status).toBe(200);
		expect(res.body.displayName).toBe("alicia");

		const calls = jest.mocked(Message.updateMany).mock.calls;
		expect(calls).toEqual([
			[{ sender: "alice" }, { $set: { sender: "alicia" } }],
			[{ recipient: "alice" }, { $set: { recipient: "alicia" } }],
			[
				{ deletedBy: "alice" },
				{ $set: { "deletedBy.$[name]": "alicia" } },
				{ arrayFilters: [{ name: "alice" }] }
			]
		]);
	});

	test("changing email to another user's email is rejected", async () => {
		const res = await request(app)
			.put("/api/users/profile")
			.set("Cookie", authCookie(alice))
			.send({ email: "bob@example.com" });
		expect(res.status).toBe(400);
		expect(alice.save).not.toHaveBeenCalled();
	});
});

describe("login input validation", () => {
	test("query operators in login are rejected", async () => {
		const res = await request(app)
			.post("/api/users/auth")
			.send({ email: { $ne: null }, password: "pw" });
		expect(res.status).toBe(400);
		expect(User.findOne).not.toHaveBeenCalled();
	});
});
