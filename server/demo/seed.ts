import mongoose from "mongoose";
import User from "../models/UserModel.js";
import Group from "../models/GroupModel.js";
import Message from "../models/MessageModel.js";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";

const { ObjectId } = mongoose.Types;

export const DEMO_PASSWORD = "password123";

// Fixed ids so a demo login cookie stays valid across server restarts
export const DEMO_USERS = [
	{ _id: new ObjectId("000000000000000000000a11"), displayName: "alice", email: "alice@demo.test" },
	{ _id: new ObjectId("000000000000000000000b0b"), displayName: "bob", email: "bob@demo.test" },
	{ _id: new ObjectId("000000000000000000000ca1"), displayName: "carol", email: "carol@demo.test" }
] as const;

const [alice, bob, carol] = DEMO_USERS;

export const DEMO_GROUP = {
	_id: new ObjectId("0000000000000000000009a1"),
	name: "Raid Night",
	members: [alice, bob] // carol is deliberately NOT a member
};

// A tiny 1x1 PNG so profile pictures can be checked in the chat header
const TINY_PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64"
);

function minutesAgo(minutes: number): Date {
	return new Date(Date.now() - minutes * 60_000);
}

/** Populates an empty database with users, a group, and conversations to test against. */
export async function seedDemoData(): Promise<void> {
	// Build indexes first so uniqueness rules (e.g. display names) apply immediately
	await Promise.all([User.init(), Group.init(), Message.init(), Friendship.init()]);

	for (const user of DEMO_USERS) {
		// Created one by one so the pre-save hook hashes each password
		await new User({
			...user,
			password: DEMO_PASSWORD,
			fullName: user.displayName[0].toUpperCase() + user.displayName.slice(1),
			bio: `Demo account for ${user.displayName}`,
			phone: "555-0100",
			groups: DEMO_GROUP.members.some((m) => m._id.equals(user._id))
				? [DEMO_GROUP._id]
				: [],
			profilePicture:
				user === bob ? { data: TINY_PNG, contentType: "image/png" } : undefined
		}).save();
	}

	const direct = (
		from: (typeof DEMO_USERS)[number],
		to: (typeof DEMO_USERS)[number],
		text: string,
		minutes: number
	) => ({
		user: from._id,
		sender: from.displayName,
		recipient: to.displayName,
		text,
		seen: false,
		timestamp: minutesAgo(minutes),
		createdAt: minutesAgo(minutes)
	});

	const groupMessage = (
		from: (typeof DEMO_USERS)[number],
		text: string,
		minutes: number
	) => ({
		user: from._id,
		sender: from.displayName,
		recipientGroup: DEMO_GROUP._id.toString(),
		text,
		seen: false,
		timestamp: minutesAgo(minutes),
		createdAt: minutesAgo(minutes)
	});

	await Message.insertMany([
		direct(alice, bob, "Hey bob, you on tonight?", 30),
		direct(bob, alice, "Yep, after 8", 28),
		direct(bob, carol, "Carol, this is a private message between bob and carol", 20),
		direct(carol, bob, "Alice should never be able to read this", 19)
	]);

	const groupMessages = await Message.insertMany([
		groupMessage(alice, "Raid starts at 9", 15),
		groupMessage(bob, "I'll bring the healer", 14)
	]);

	await new Group({
		_id: DEMO_GROUP._id,
		name: DEMO_GROUP.name,
		users: DEMO_GROUP.members.map((m) => m._id),
		createdBy: alice._id,
		messages: groupMessages.map((m) => m._id)
	}).save();

	// Friends: alice-bob and bob-carol are friends; carol has asked alice
	const friendship = (
		requester: (typeof DEMO_USERS)[number],
		recipient: (typeof DEMO_USERS)[number],
		accepted: boolean
	) => ({
		requester: requester._id,
		recipient: recipient._id,
		pairKey: pairKeyFor(requester._id, recipient._id),
		status: accepted ? "accepted" : "pending",
		acceptedAt: accepted ? minutesAgo(60) : undefined
	});

	await Friendship.insertMany([
		friendship(alice, bob, true),
		friendship(bob, carol, true),
		friendship(carol, alice, false)
	]);
}
