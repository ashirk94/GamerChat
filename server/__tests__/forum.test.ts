/**
 * Forum tests against a real (in-memory) MongoDB: posting, replying, filtering by
 * skill level and genre, the player directory, and who may delete what.
 */
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createChatApp, type ChatApp } from "../app.js";
import { seedDemoData, DEMO_PASSWORD } from "../demo/seed.js";

process.env.JWT_SECRET = "forum-test-secret";

let mongo: MongoMemoryServer;
let chat: ChatApp;
let baseUrl: string;
const cookies: Record<string, string> = {};

async function login(email: string): Promise<string> {
	const res = await fetch(`${baseUrl}/api/users/auth`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ email, password: DEMO_PASSWORD })
	});
	expect(res.status).toBe(201);
	return res.headers.get("set-cookie")!.split(";")[0];
}

async function api(as: string, method: string, path: string, body?: unknown) {
	const res = await fetch(`${baseUrl}/api/forum${path}`, {
		method,
		headers: { "Content-Type": "application/json", Cookie: cookies[as] },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
	return { status: res.status, body: (await res.json()) as any };
}

beforeAll(async () => {
	mongo = await MongoMemoryServer.create();
	await mongoose.connect(mongo.getUri("forum-test"));
	await seedDemoData();
	chat = createChatApp();
	await new Promise<void>((resolve) => chat.httpServer.listen(0, resolve));
	baseUrl = `http://localhost:${(chat.httpServer.address() as AddressInfo).port}`;
	for (const name of ["karim", "camila", "jiwoo", "imani"]) cookies[name] = await login(`${name}@demo.test`);
});

afterAll(async () => {
	chat.io.close();
	await new Promise((resolve) => chat.httpServer.close(resolve));
	await mongoose.disconnect();
	await mongo.stop();
});

test("requires login", async () => {
	const res = await fetch(`${baseUrl}/api/forum/posts`);
	expect(res.status).toBe(401);
});

test("lists seeded posts, newest activity first, without bodies", async () => {
	const { status, body } = await api("karim", "GET", "/posts");
	expect(status).toBe(200);
	expect(body.total).toBe(7);
	expect(body.posts[0].title).toMatch(/second healer/);
	expect(body.posts[0].body).toBeUndefined();
	expect(body.posts[0].author.displayName).toBe("Karim");
});

test("filters by category, genre, and skill (which also includes 'Any')", async () => {
	const lfg = await api("karim", "GET", "/posts?category=looking-for-group");
	expect(lfg.body.posts).toHaveLength(3);

	const fighting = await api("karim", "GET", "/posts?genre=Fighting");
	expect(fighting.body.posts.map((p: any) => p.game)).toEqual(["Clash Legends"]);

	const beginner = await api("karim", "GET", "/posts?skill=Beginner");
	const titles = beginner.body.posts.map((p: any) => p.skillLevel);
	expect(titles.every((level: string) => level === "Beginner" || level === "Any")).toBe(true);
	expect(titles).toContain("Beginner");

	const search = await api("karim", "GET", "/posts?q=duo");
	expect(search.body.posts).toHaveLength(1);

	expect((await api("karim", "GET", "/posts?genre=Nonsense")).status).toBe(400);
	expect((await api("karim", "GET", "/posts?skill=Godlike")).status).toBe(400);
});

test("a regex in the search box is treated as plain text", async () => {
	const { status, body } = await api("karim", "GET", "/posts?q=.*");
	expect(status).toBe(200);
	expect(body.total).toBe(0);
});

test("creates a post, replies to it, and bumps the thread", async () => {
	const created = await api("jiwoo", "POST", "/posts", {
		title: "Anyone up for co-op horror this weekend?",
		body: "Looking for two more people.",
		category: "looking-for-group",
		game: "Dark Hollow",
		genres: ["Horror", "Survival & Sandbox"],
		skillLevel: "Casual"
	});
	expect(created.status).toBe(201);
	const id = created.body._id;

	const reply = await api("imani", "POST", `/posts/${id}/replies`, { body: "Count me in!" });
	expect(reply.status).toBe(201);

	const thread = await api("jiwoo", "GET", `/posts/${id}`);
	expect(thread.body.post.replyCount).toBe(1);
	expect(thread.body.post.genres).toEqual(["Horror", "Survival & Sandbox"]);
	expect(thread.body.replies).toHaveLength(1);
	expect(thread.body.replies[0].author.displayName).toBe("Imani");

	const list = await api("jiwoo", "GET", "/posts");
	expect(list.body.posts[0]._id).toBe(id);
});

test("rejects invalid posts", async () => {
	const valid = { title: "t", body: "b", category: "general" };
	expect((await api("jiwoo", "POST", "/posts", { ...valid, title: "" })).status).toBe(400);
	expect((await api("jiwoo", "POST", "/posts", { ...valid, category: "spam" })).status).toBe(400);
	expect((await api("jiwoo", "POST", "/posts", { ...valid, genres: ["Made Up"] })).status).toBe(400);
	expect((await api("jiwoo", "POST", "/posts", { ...valid, skillLevel: "Godlike" })).status).toBe(400);
	expect((await api("jiwoo", "POST", "/posts", { ...valid, title: "x".repeat(121) })).status).toBe(400);
	expect((await api("jiwoo", "POST", "/posts", { ...valid, title: { $ne: null } })).status).toBe(400);
	expect((await api("jiwoo", "GET", "/posts/not-an-id")).status).toBe(400);
	expect((await api("jiwoo", "GET", `/posts/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
});

test("only the author can delete a post or reply", async () => {
	const created = await api("camila", "POST", "/posts", { title: "Temp", body: "Temp", category: "general" });
	const id = created.body._id;
	const reply = await api("imani", "POST", `/posts/${id}/replies`, { body: "hello" });

	expect((await api("imani", "DELETE", `/posts/${id}`)).status).toBe(404);
	expect((await api("camila", "DELETE", `/posts/${id}/replies/${reply.body._id}`)).status).toBe(404);

	expect((await api("imani", "DELETE", `/posts/${id}/replies/${reply.body._id}`)).status).toBe(200);
	expect((await api("camila", "GET", `/posts/${id}`)).body.post.replyCount).toBe(0);

	expect((await api("camila", "DELETE", `/posts/${id}`)).status).toBe(200);
	expect((await api("camila", "GET", `/posts/${id}`)).status).toBe(404);
});

test("player directory groups by skill and genre and hides private profiles", async () => {
	const all = await api("karim", "GET", "/players");
	const names = all.body.map((p: any) => p.displayName);
	expect(names).toContain("Camila");
	expect(names).not.toContain("Arjun"); // Private profile

	const competitive = await api("karim", "GET", "/players?skill=Competitive");
	expect(competitive.body.map((p: any) => p.displayName)).toEqual(["Camila"]);

	const rpg = await api("karim", "GET", "/players?genre=RPG");
	expect(rpg.body.map((p: any) => p.displayName).sort()).toEqual(["Imani", "Karim"]);
	expect(rpg.body[0]).not.toHaveProperty("email");
});

test("profile updates validate and store skill level and genres", async () => {
	const update = async (fields: Record<string, string>) => {
		const form = new FormData();
		for (const [key, value] of Object.entries(fields)) form.append(key, value);
		const res = await fetch(`${baseUrl}/api/users/profile`, {
			method: "PUT",
			headers: { Cookie: cookies.jiwoo },
			body: form
		});
		return { status: res.status, body: (await res.json()) as any };
	};

	const ok = await update({ skillLevel: "Advanced", genres: JSON.stringify(["Strategy", "Strategy", "RPG"]) });
	expect(ok.status).toBe(200);
	expect(ok.body.skillLevel).toBe("Advanced");
	expect(ok.body.genres).toEqual(["Strategy", "RPG"]);

	expect((await update({ skillLevel: "Godlike" })).status).toBe(400);
	expect((await update({ genres: JSON.stringify(["Nope"]) })).status).toBe(400);
	expect((await update({ genres: "not json" })).status).toBe(400);

	const cleared = await update({ skillLevel: "" });
	expect(cleared.body.skillLevel).toBe("");
});
