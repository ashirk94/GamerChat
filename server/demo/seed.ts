import mongoose from "mongoose";
import User from "../models/UserModel.js";
import Group from "../models/GroupModel.js";
import Message from "../models/MessageModel.js";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";

const { ObjectId } = mongoose.Types;

export const DEMO_PASSWORD = "password123";

// Fixed ids so a demo login cookie stays valid across server restarts
export const DEMO_USERS = [
	{
		_id: new ObjectId("000000000000000000000a11"),
		displayName: "Aisha",
		email: "aisha@demo.test",
		fullName: "Aisha Rahman",
		location: "Toronto, Canada",
		bio: "Raid leader and healer main. Always up for a late-night dungeon.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000b0b"),
		displayName: "Mateo",
		email: "mateo@demo.test",
		fullName: "Mateo García",
		location: "Mexico City, Mexico",
		bio: "Tank, shot-caller, and part-time speedrunner.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000ca1"),
		displayName: "Mei",
		email: "mei@demo.test",
		fullName: "Mei Chen",
		location: "Singapore",
		bio: "Strategy games, rhythm games, and anything with a leaderboard.",
		visibility: "Friends Only"
	},
	{
		_id: new ObjectId("000000000000000000000d01"),
		displayName: "Priya",
		email: "priya@demo.test",
		fullName: "Priya Patel",
		location: "Bengaluru, India",
		bio: "Competitive FPS. Looking for a duo partner.",
		visibility: "Private"
	},
	{
		_id: new ObjectId("000000000000000000000e01"),
		displayName: "Kwame",
		email: "kwame@demo.test",
		fullName: "Kwame Mensah",
		location: "Accra, Ghana",
		bio: "Fighting games and co-op RPGs. Say hi!",
		visibility: "Public"
	}
] as const;

type DemoUser = (typeof DEMO_USERS)[number];
const [aisha, mateo, mei, priya, kwame] = DEMO_USERS;

export const DEMO_GROUP = {
	_id: new ObjectId("0000000000000000000009a1"),
	name: "Raid Night",
	owner: aisha,
	members: [aisha, mateo] // Mei is deliberately NOT a member
};

// A tiny 1x1 PNG so profile pictures can be checked in the UI
const TINY_PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64"
);

function minutesAgo(minutes: number): Date {
	return new Date(Date.now() - minutes * 60_000);
}

/**
 * Populates an empty database with users, friendships, a group, and conversations.
 *
 * Friends: Aisha–Mateo, Aisha–Kwame, Mateo–Mei, Mateo–Priya.
 * Pending requests: Mei → Aisha, Priya → Kwame.
 * Profiles: Mei is "Friends Only" and Priya is "Private", to show visibility.
 */
export async function seedDemoData(): Promise<void> {
	// Build indexes first so uniqueness rules (e.g. display names) apply immediately
	await Promise.all([User.init(), Group.init(), Message.init(), Friendship.init()]);

	for (const user of DEMO_USERS) {
		// Created one by one so the pre-save hook hashes each password
		await new User({
			...user,
			password: DEMO_PASSWORD,
			phone: "555-0100",
			groups: DEMO_GROUP.members.some((m) => m._id.equals(user._id)) ? [DEMO_GROUP._id] : [],
			profilePicture: user === mateo ? { data: TINY_PNG, contentType: "image/png" } : undefined
		}).save();
	}

	const friendship = (requester: DemoUser, recipient: DemoUser, accepted: boolean) => ({
		requester: requester._id,
		recipient: recipient._id,
		pairKey: pairKeyFor(requester._id, recipient._id),
		status: accepted ? "accepted" : "pending",
		acceptedAt: accepted ? minutesAgo(24 * 60) : undefined
	});

	await Friendship.insertMany([
		friendship(aisha, mateo, true),
		friendship(kwame, aisha, true),
		friendship(mateo, mei, true),
		friendship(priya, mateo, true),
		friendship(mei, aisha, false),
		friendship(priya, kwame, false)
	]);

	const direct = (from: DemoUser, to: DemoUser, text: string, minutes: number) => ({
		user: from._id,
		sender: from.displayName,
		recipient: to.displayName,
		text,
		seen: false,
		timestamp: minutesAgo(minutes),
		createdAt: minutesAgo(minutes)
	});

	const groupMessage = (from: DemoUser, text: string, minutes: number) => ({
		user: from._id,
		sender: from.displayName,
		recipientGroup: DEMO_GROUP._id.toString(),
		text,
		seen: false,
		timestamp: minutesAgo(minutes),
		createdAt: minutesAgo(minutes)
	});

	await Message.insertMany([
		direct(aisha, mateo, "Hey Mateo, you on tonight?", 30),
		direct(mateo, aisha, "Yep, after 8", 28),
		direct(mateo, mei, "Mei, this is a private message between Mateo and Mei", 20),
		direct(mei, mateo, "Aisha should never be able to read this", 19),
		direct(kwame, aisha, "GG last night! Same time tomorrow?", 45),
		direct(priya, mateo, "Want to duo queue later?", 12)
	]);

	const groupMessages = await Message.insertMany([
		groupMessage(aisha, "Raid starts at 9", 15),
		groupMessage(mateo, "I'll bring the healer", 14)
	]);

	await new Group({
		_id: DEMO_GROUP._id,
		name: DEMO_GROUP.name,
		users: DEMO_GROUP.members.map((m) => m._id),
		createdBy: DEMO_GROUP.owner._id,
		messages: groupMessages.map((m) => m._id)
	}).save();
}
