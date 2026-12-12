import request from "supertest";
import express from "express";
import { notFound, errorHandler } from "../middleware/errorMiddleware.js";

function buildApp() {
	const app = express();
	app.use(express.json());
	app.get("/client-error", (req, res) => {
		res.status(403);
		throw new Error("Not allowed");
	});
	app.get("/server-error", () => {
		throw new Error("connect ECONNREFUSED 10.0.0.5:27017 (secret internals)");
	});
	app.get("/cast-error", () => {
		const error = new Error('Cast to ObjectId failed for value "x"');
		error.name = "CastError";
		throw error;
	});
	app.post("/json", (req, res) => {
		res.json(req.body);
	});
	app.use(notFound);
	app.use(errorHandler);
	return app;
}

const originalEnv = process.env.NODE_ENV;

beforeEach(() => {
	jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	process.env.NODE_ENV = originalEnv;
	jest.restoreAllMocks();
});

describe("errorHandler", () => {
	test("client errors keep their status and message", async () => {
		const res = await request(buildApp()).get("/client-error");
		expect(res.status).toBe(403);
		expect(res.body).toEqual({ message: "Not allowed" });
	});

	test("server errors hide internals and are logged", async () => {
		process.env.NODE_ENV = "production";
		const res = await request(buildApp()).get("/server-error");
		expect(res.status).toBe(500);
		expect(res.body).toEqual({ message: "Internal Server Error" });
		expect(console.error).toHaveBeenCalled();
	});

	test("stack traces are hidden unless NODE_ENV is development", async () => {
		delete process.env.NODE_ENV; // e.g. a deploy that forgot to set it
		const res = await request(buildApp()).get("/client-error");
		expect(res.body.stack).toBeUndefined();
	});

	test("development shows details and stack traces", async () => {
		process.env.NODE_ENV = "development";
		const res = await request(buildApp()).get("/server-error");
		expect(res.status).toBe(500);
		expect(res.body.message).toMatch(/ECONNREFUSED/);
		expect(res.body.stack).toEqual(expect.any(String));
	});

	test("invalid ids are a 400 with a generic message", async () => {
		const res = await request(buildApp()).get("/cast-error");
		expect(res.status).toBe(400);
		expect(res.body).toEqual({ message: "Invalid id" });
	});

	test("malformed JSON bodies are a 400", async () => {
		const res = await request(buildApp())
			.post("/json")
			.set("Content-Type", "application/json")
			.send("{oops");
		expect(res.status).toBe(400);
	});

	test("unknown routes are a 404", async () => {
		const res = await request(buildApp()).get("/nope");
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ message: "Not Found - /nope" });
	});
});
