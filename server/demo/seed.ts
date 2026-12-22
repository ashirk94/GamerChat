import { readFileSync } from "node:fs";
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
		displayName: "Karim",
		username: "karim",
		friendCode: "KR7M-4TXA",
		skillLevel: "Advanced",
		genres: ["MMO", "RPG"],
		email: "karim@demo.test",
		fullName: "Karim Haddad",
		location: "Dubai, UAE",
		bio: "Raid leader and healer main. Always up for a late-night dungeon.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000b0b"),
		displayName: "Camila",
		username: "camila",
		friendCode: "CM3R-9WBE",
		skillLevel: "Competitive",
		genres: ["Shooter", "MOBA", "Battle Royale"],
		email: "camila@demo.test",
		fullName: "Camila Reyes",
		location: "Mexico City, Mexico",
		bio: "Tank, shot-caller, and part-time speedrunner.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000ca1"),
		displayName: "Jiwoo",
		username: "jiwoo_kim",
		friendCode: "JW5K-2QZR",
		skillLevel: "Intermediate",
		genres: ["Strategy", "Puzzle & Party"],
		email: "jiwoo@demo.test",
		fullName: "Jiwoo Kim",
		location: "Seoul, South Korea",
		bio: "Strategy games, rhythm games, and anything with a leaderboard.",
		visibility: "Friends Only"
	},
	{
		_id: new ObjectId("000000000000000000000d01"),
		displayName: "Arjun",
		username: "arjun",
		friendCode: "AR4Y-7NHD",
		skillLevel: "Competitive",
		genres: ["Shooter"],
		email: "arjun@demo.test",
		fullName: "Arjun Mehta",
		location: "Bengaluru, India",
		bio: "Competitive FPS. Looking for a duo partner.",
		visibility: "Private"
	},
	{
		_id: new ObjectId("000000000000000000000e01"),
		displayName: "Imani",
		username: "imani",
		friendCode: "NM8M-3EVC",
		skillLevel: "Casual",
		genres: ["Fighting", "RPG"],
		email: "imani@demo.test",
		fullName: "Imani Brooks",
		location: "Atlanta, USA",
		bio: "Fighting games and co-op RPGs. Say hi!",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000f01"),
		displayName: "Connor",
		username: "connor",
		friendCode: "CN6P-5XHF",
		skillLevel: "Intermediate",
		genres: ["Survival & Sandbox", "Simulation", "Sports & Racing"],
		email: "connor@demo.test",
		fullName: "Connor Walsh",
		location: "Seattle, USA",
		bio: "Builds giant factories, then crashes them. Weekend racing league regular.",
		visibility: "Public"
	},
	{
		_id: new ObjectId("000000000000000000000f02"),
		displayName: "Hannah",
		username: "hannah",
		friendCode: "HN9T-2DKW",
		skillLevel: "Beginner",
		genres: ["Horror", "Puzzle & Party", "Action & Adventure"],
		email: "hannah@demo.test",
		fullName: "Hannah Becker",
		location: "Berlin, Germany",
		bio: "New to multiplayer. Co-op horror and cozy puzzle games are my speed.",
		visibility: "Public"
	}
] as const;

type DemoUser = (typeof DEMO_USERS)[number];
const [karim, camila, jiwoo, arjun, imani, connor, hannah] = DEMO_USERS;

export const DEMO_GROUP = {
	_id: new ObjectId("0000000000000000000009a1"),
	name: "Raid Night",
	owner: karim,
	members: [karim, camila] // Jiwoo is deliberately NOT a member
};

// Demo profile pictures (384px portraits) in demo/avatars/, named after each user
function avatarFor(displayName: string): { data: Buffer; contentType: string } {
	return {
		data: readFileSync(new URL(`./avatars/${displayName.toLowerCase()}.jpg`, import.meta.url)),
		contentType: "image/jpeg"
	};
}

function minutesAgo(minutes: number): Date {
	return new Date(Date.now() - minutes * 60_000);
}

/**
 * Populates an empty database with users, friendships, a group, conversations,
 * and forum threads.
 *
 * Friends: Karim–Camila, Karim–Imani, Karim–Connor, Camila–Jiwoo, Camila–Arjun, Imani–Hannah.
 * Pending requests: Jiwoo → Karim, Arjun → Imani, Hannah → Connor.
 * Profiles: Jiwoo is "Friends Only" and Arjun is "Private", to show visibility.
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
			profilePicture: avatarFor(user.displayName)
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
		friendship(karim, camila, true),
		friendship(imani, karim, true),
		friendship(connor, karim, true),
		friendship(hannah, imani, true),
		friendship(camila, jiwoo, true),
		friendship(arjun, camila, true),
		friendship(jiwoo, karim, false),
		friendship(arjun, imani, false),
		friendship(hannah, connor, false)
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
		direct(karim, camila, "Hey Camila, you on tonight?", 30),
		direct(camila, karim, "Yep, after 8", 28),
		direct(camila, jiwoo, "Jiwoo, this is a private message between Camila and Jiwoo", 20),
		direct(jiwoo, camila, "Karim should never be able to read this", 19),
		direct(imani, karim, "GG last night! Same time tomorrow?", 45),
		direct(arjun, camila, "Want to duo queue later?", 12),
		direct(connor, karim, "Finally finished the factory. Want a tour?", 8),
		direct(imani, hannah, "Co-op horror night this weekend? I'll go first through the dark hallways.", 6)
	]);

	const groupMessages = await Message.insertMany([
		groupMessage(karim, "Raid starts at 9", 15),
		groupMessage(camila, "I'll bring the healer", 14)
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
	const [lfgRaid, lfgDuo, talkFighting, , , lfgHorror, talkRacing] = await ForumPost.insertMany([
		{
			author: karim._id,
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
			author: camila._id,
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
			author: imani._id,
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
			author: jiwoo._id,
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
			author: karim._id,
			title: "Welcome to the GamerChat forum",
			body: "Find a group in Looking for Group, talk games in Game Talk, and everything else goes in General. Set your skill level and the kinds of games you play on your profile and you'll show up in the Players tab.",
			category: "general",
			genres: [],
			skillLevel: "Any",
			replyCount: 0,
			lastActivityAt: minutesAgo(600),
			createdAt: minutesAgo(720)
		},
		{
			author: hannah._id,
			title: "Beginner-friendly co-op horror group?",
			body: "I love horror games but I'm too scared to play them alone. Looking for patient people to team up with on weekends. No experience needed, screaming is encouraged.",
			category: "looking-for-group",
			game: "Lanternfall",
			genres: ["Horror", "Action & Adventure"],
			skillLevel: "Beginner",
			replyCount: 1,
			lastActivityAt: minutesAgo(70),
			createdAt: minutesAgo(130)
		},
		{
			author: connor._id,
			title: "Is a racing wheel worth it for a casual league?",
			body: "I race in a weekly casual league on a controller and I'm tempted by a wheel. Is the upgrade worth the money, or should I just keep practicing?",
			category: "game-talk",
			game: "Apex Circuit",
			genres: ["Sports & Racing"],
			skillLevel: "Intermediate",
			replyCount: 1,
			lastActivityAt: minutesAgo(40),
			createdAt: minutesAgo(95)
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
		reply(lfgRaid, camila, "I can bring a backup healer if you're stuck. Thursday works for me.", 60),
		reply(lfgRaid, karim, "Perfect, add me as a friend and we'll sort out the roster in the group chat.", 35),
		reply(lfgDuo, arjun, "I'm Diamond 2 and play evenings too. Sending you a friend request now.", 90),
		reply(talkFighting, camila, "Start with the training mode's frame data display and learn your own punishable moves first.", 180),
		reply(lfgHorror, imani, "Count me in. I'll happily go first through the dark hallways. Sending you a friend request.", 70),
		reply(talkRacing, karim, "A wheel makes a big difference for consistency. Start with a mid-range one and see if you stick with it.", 40)
	]);
}
