import request from "supertest";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import groupRoutes from "../routes/GroupRoutes.js";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";
import User from "../models/UserModel.js";
import Group from "../models/GroupModel.js";
import Message from "../models/MessageModel.js";
import { areFriends, friendsAmong } from "../utils/friends.js";

process.env.JWT_SECRET = "test-secret";

const oid = () => new mongoose.Types.ObjectId();
const ALICE = { _id: oid(), displayName: "alice" }; // member
const BOB = { _id: oid(), displayName: "bob" }; // member
const MALLORY = { _id: oid(), displayName: "mallory" }; // not a member
const GROUP_ID = oid();

jest.mock("../models/UserModel.js", () => ({
	__esModule: true,
	default: { findById: jest.fn(), find: jest.fn(), updateMany: jest.fn() }
}));

jest.mock("../models/GroupModel.js", () => {
	const MockGroup = jest.fn();
	Object.assign(MockGroup, { findOne: jest.fn(), find: jest.fn() });
	return { __esModule: true, default: MockGroup };
});

// alice's only friend is bob
jest.mock("../utils/friends.js", () => ({ areFriends: jest.fn(), friendsAmong: jest.fn() }));

jest.mock("../models/MessageModel.js", () => {
	const MockMessage = jest.fn();
	Object.assign(MockMessage, { find: jest.fn(), updateMany: jest.fn() });
	return { __esModule: true, default: MockMessage };
});

const GroupMock = Group as unknown as jest.Mock & { findOne: jest.Mock; find: jest.Mock };
const MessageMock = Message as unknown as jest.Mock & {
	find: jest.Mock;
	updateMany: jest.Mock;
};

const authCookie = (user: { _id: mongoose.Types.ObjectId }) =>
	`jwt=${jwt.sign({ id: user._id.toString() }, "test-secret")}`;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/groups", groupRoutes);
app.use(notFound);
app.use(errorHandler);

beforeEach(() => {
	jest.clearAllMocks();
	jest.spyOn(console, "error").mockImplementation(() => {});

	const users = [ALICE, BOB, MALLORY];
	jest.mocked(User.findById).mockImplementation(((id: unknown) =>
		Promise.resolve(users.find((u) => u._id.equals(String(id))) ?? null)) as never);
	jest.mocked(User.find).mockImplementation(((filter: { _id: { $in: string[] } }) =>
		Promise.resolve(
			users.filter((u) => filter._id.$in.includes(u._id.toString()))
		)) as never);
	jest.mocked(User.updateMany).mockResolvedValue({} as never);
	jest.mocked(friendsAmong).mockImplementation(async (_me, others) =>
		new Set(others.map(String).filter((id) => id === BOB._id.toString()))
	);
	jest.mocked(areFriends).mockImplementation(async (_a, b) => String(b) === BOB._id.toString());

	// Group.findOne({ _id, users: callerId }) only matches for members
	GroupMock.findOne.mockImplementation((filter: { _id: string; users: unknown }) => {
		const isMember = [ALICE._id, BOB._id].some((id) => id.equals(String(filter.users)));
		if (filter._id !== GROUP_ID.toString() || !isMember) return Promise.resolve(null);
		return Promise.resolve({
			_id: GROUP_ID,
			users: [ALICE._id, BOB._id],
			messages: [],
			save: jest.fn().mockResolvedValue(undefined),
			populate: jest.fn().mockResolvedValue(undefined)
		});
	});
	GroupMock.mockImplementation((doc: object) => ({
		save: () => Promise.resolve({ _id: GROUP_ID, ...doc })
	}));
	MessageMock.find.mockReturnValue({
		sort: () => ({ populate: jest.fn().mockResolvedValue([]) })
	});
	MessageMock.updateMany.mockResolvedValue({});
	MessageMock.mockImplementation((doc: object) => ({
		_id: oid(),
		...doc,
		save: jest.fn().mockResolvedValue(undefined)
	}));
});

const groupUrl = (suffix = "") => `/api/groups/${GROUP_ID}${suffix}`;

describe("group routes require membership", () => {
	test("members can read group messages", async () => {
		const res = await request(app).get(groupUrl("/messages")).set("Cookie", authCookie(ALICE));
		expect(res.status).toBe(200);
		expect(MessageMock.find).toHaveBeenCalledWith({
			recipientGroup: GROUP_ID.toString(),
			deletedBy: { $ne: "alice" }
		});
	});

	test("non-members cannot read group messages (indistinguishable from a missing group)", async () => {
		const res = await request(app).get(groupUrl("/messages")).set("Cookie", authCookie(MALLORY));
		expect(res.status).toBe(404);
		expect(MessageMock.find).not.toHaveBeenCalled();
	});

	test("non-members cannot view the group", async () => {
		const res = await request(app).get(groupUrl()).set("Cookie", authCookie(MALLORY));
		expect(res.status).toBe(404);
	});

	test("non-members cannot post to the group", async () => {
		const res = await request(app)
			.post(groupUrl("/message"))
			.set("Cookie", authCookie(MALLORY))
			.send({ message: "spam" });
		expect(res.status).toBe(404);
		expect(MessageMock).not.toHaveBeenCalled();
	});

	test("non-members cannot add themselves", async () => {
		const res = await request(app)
			.put(groupUrl("/add-user"))
			.set("Cookie", authCookie(MALLORY))
			.send({ userId: MALLORY._id.toString() });
		expect(res.status).toBe(404);
	});

	test("members can delete the group's history for themselves", async () => {
		const res = await request(app).post(groupUrl("/delete")).set("Cookie", authCookie(ALICE));
		expect(res.status).toBe(200);
		expect(MessageMock.updateMany).toHaveBeenCalledWith(
			{ recipientGroup: GROUP_ID.toString() },
			{ $addToSet: { deletedBy: "alice" } }
		);
	});

	test("non-members cannot delete a group's history", async () => {
		const res = await request(app).post(groupUrl("/delete")).set("Cookie", authCookie(MALLORY));
		expect(res.status).toBe(404);
		expect(MessageMock.updateMany).not.toHaveBeenCalled();
	});

	test("invalid group ids are rejected", async () => {
		const res = await request(app)
			.get("/api/groups/not-an-id/messages")
			.set("Cookie", authCookie(ALICE));
		expect(res.status).toBe(400);
	});

	test("posting uses the authenticated sender, not the request body", async () => {
		const res = await request(app)
			.post(groupUrl("/message"))
			.set("Cookie", authCookie(ALICE))
			.send({ message: "hello", sender: "bob" });
		expect(res.status).toBe(201);
		expect(MessageMock).toHaveBeenCalledWith(
			expect.objectContaining({ sender: "alice", user: ALICE._id, text: "hello" })
		);
	});
});

describe("group creation", () => {
	test("the creator is always a member", async () => {
		const res = await request(app)
			.post("/api/groups")
			.set("Cookie", authCookie(ALICE))
			.send({ name: "squad", userIds: [BOB._id.toString()] });
		expect(res.status).toBe(201);
		const created = GroupMock.mock.calls[0][0] as { users: mongoose.Types.ObjectId[] };
		expect(created.users.map(String).sort()).toEqual(
			[ALICE._id.toString(), BOB._id.toString()].sort()
		);
	});

	test("only friends can be put in a group (unknown ids included)", async () => {
		for (const id of [MALLORY._id.toString(), oid().toString()]) {
			const res = await request(app)
				.post("/api/groups")
				.set("Cookie", authCookie(ALICE))
				.send({ name: "squad", userIds: [BOB._id.toString(), id] });
			expect(res.status).toBe(400);
			expect(res.body.message).toBe("You can only add friends to a group");
		}
		expect(GroupMock).not.toHaveBeenCalled();
	});

	test("malformed member lists are rejected", async () => {
		const res = await request(app)
			.post("/api/groups")
			.set("Cookie", authCookie(ALICE))
			.send({ name: "squad", userIds: { $ne: null } });
		expect(res.status).toBe(400);
		expect(GroupMock).not.toHaveBeenCalled();
	});
});
