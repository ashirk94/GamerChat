import mongoose from "mongoose";
import User from "../models/UserModel.js";
import Group from "../models/GroupModel.js";
import Message from "../models/MessageModel.js";
import Friendship, { pairKeyFor } from "../models/FriendshipModel.js";
import ForumPost from "../models/ForumPostModel.js";
import ForumReply from "../models/ForumReplyModel.js";

const { ObjectId } = mongoose.Types;

export const DEMO_PASSWORD = "password123";

// Fixed ids so a demo login cookie stays valid across server restarts
export const DEMO_USERS = [
	{
		_id: new ObjectId("000000000000000000000a11"),
		displayName: "Aisha",
		username: "aisha",
		friendCode: "KQ7M-4TXA",
		skillLevel: "Advanced",
		genres: ["MMO", "RPG"],
		email: "aisha@demo.test",
		fullName: "Aisha Rahman",
		location: "Toronto, Canada",
		bio: "Raid leader and healer main. Always up for a late-night dungeon.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000b0b"),
		displayName: "Mateo",
		username: "mateo",
		friendCode: "MT3R-9WBE",
		skillLevel: "Competitive",
		genres: ["Shooter", "MOBA", "Battle Royale"],
		email: "mateo@demo.test",
		fullName: "Mateo García",
		location: "Mexico City, Mexico",
		bio: "Tank, shot-caller, and part-time speedrunner.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000ca1"),
		displayName: "Mei",
		username: "mei_chen",
		friendCode: "MEK5-2QZR",
		skillLevel: "Intermediate",
		genres: ["Strategy", "Puzzle & Party"],
		email: "mei@demo.test",
		fullName: "Mei Chen",
		location: "Singapore",
		bio: "Strategy games, rhythm games, and anything with a leaderboard.",
		visibility: "Friends Only"
	},
	{
		_id: new ObjectId("000000000000000000000d01"),
		displayName: "Priya",
		username: "priya",
		friendCode: "PR4Y-7NHD",
		skillLevel: "Competitive",
		genres: ["Shooter"],
		email: "priya@demo.test",
		fullName: "Priya Patel",
		location: "Bengaluru, India",
		bio: "Competitive FPS. Looking for a duo partner.",
		visibility: "Private"
	},
	{
		_id: new ObjectId("000000000000000000000e01"),
		displayName: "Kwame",
		username: "kwame",
		friendCode: "KW8M-3EVC",
		skillLevel: "Casual",
		genres: ["Fighting", "RPG"],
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
 * Populates an empty database with users, friendships, a group, conversations,
 * and forum threads.
 *
 * Friends: Aisha–Mateo, Aisha–Kwame, Mateo–Mei, Mateo–Priya.
 * Pending requests: Mei → Aisha, Priya → Kwame.
 * Profiles: Mei is "Friends Only" and Priya is "Private", to show visibility.
 */
export async function seedDemoData(): Promise<void> {
	// Build indexes first so uniqueness rules (e.g. display names) apply immediately
	await Promise.all([User.init(), Group.init(), Message.init(), Friendship.init(), ForumPost.init(), ForumReply.init()]);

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

	await seedForum();
}

async function seedForum(): Promise<void> {
	const [lfgRaid, lfgDuo, talkFighting] = await ForumPost.insertMany([
		{
			author: aisha._id,
			title: "Raid Night is recruiting a second healer",
			body: "We run weekly raids on Thursday at 9 PM Eastern. We're friendly and a little chaotic, and looking for one more healer who can commit to a night a week. Intermediate or better please, reply here or message me.",
			category: "looking-for-group",
			game: "Aetherfall Online",
			genres: ["MMO", "RPG"],
			skillLevel: "Intermediate",
			replyCount: 2,
			lastActivityAt: minutesAgo(35),
			createdAt: minutesAgo(155)
		},
		{
			author: mateo._id,
			title: "Looking for a duo partner, Diamond or higher",
			body: "Main tank here, mostly playing in the evenings (UTC-6). I'd like someone who communicates and doesn't tilt. Voice chat required.",
			category: "looking-for-group",
			game: "Sector Zero",
			genres: ["Shooter", "Battle Royale"],
			skillLevel: "Competitive",
			replyCount: 1,
			lastActivityAt: minutesAgo(90),
			createdAt: minutesAgo(210)
		},
		{
			author: kwame._id,
			title: "Best way to learn frame data as a total beginner?",
			body: "I keep getting punished and I think it's because I don't understand frame data. Any recommended training mode drills or videos?",
			category: "game-talk",
			game: "Clash Legends",
			genres: ["Fighting"],
			skillLevel: "Beginner",
			replyCount: 1,
			lastActivityAt: minutesAgo(180),
			createdAt: minutesAgo(300)
		},
		{
			author: mei._id,
			title: "Underrated strategy games from the last few years?",
			body: "I've played everything popular. What's a hidden gem with a good campaign or a strong ranked ladder?",
			category: "game-talk",
			genres: ["Strategy"],
			skillLevel: "Any",
			replyCount: 0,
			lastActivityAt: minutesAgo(300),
			createdAt: minutesAgo(420)
		},
		{
			author: aisha._id,
			title: "Welcome to the GamerChat forum",
			body: "Find a group in Looking for Group, talk games in Game Talk, and everything else goes in General. Set your skill level and the kinds of games you play on your profile and you'll show up in the Players tab.",
			category: "general",
			genres: [],
			skillLevel: "Any",
			replyCount: 0,
			lastActivityAt: minutesAgo(600),
			createdAt: minutesAgo(720)
		}
	]);

	const reply = (post: { _id: unknown }, from: DemoUser, body: string, minutes: number) => ({
		post: post._id,
		author: from._id,
		body,
		createdAt: minutesAgo(minutes),
		updatedAt: minutesAgo(minutes)
	});

	await ForumReply.insertMany([
		reply(lfgRaid, mateo, "I can bring a backup healer if you're stuck. Thursday works for me.", 60),
		reply(lfgRaid, aisha, "Perfect, add me as a friend and we'll sort out the roster in the group chat.", 35),
		reply(lfgDuo, priya, "I'm Diamond 2 and play evenings too. Sending you a friend request now.", 90),
		reply(talkFighting, mateo, "Start with the training mode's frame data display and learn your own punishable moves first.", 180)
	]);
}
