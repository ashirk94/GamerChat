/**
 * The server must refuse to start when it can't work, rather than running
 * without a database or a JWT secret.
 */
import { spawn } from "node:child_process";
import path from "node:path";

jest.setTimeout(60_000);

const repoRoot = path.resolve(__dirname, "..", "..");
const tsxCli = path.join(repoRoot, "node_modules", "tsx", "dist", "cli.mjs");

function startServer(env: Record<string, string>): Promise<{ code: number | null; output: string }> {
	return new Promise((resolve) => {
		const child = spawn(process.execPath, [tsxCli, "server/server.ts"], {
			cwd: repoRoot,
			// Empty strings count as "set" for dotenv, so a developer's .env can't fill them in
			env: { ...process.env, NODE_ENV: "test", PORT: "0", ...env }
		});
		let output = "";
		child.stdout.on("data", (chunk) => (output += chunk));
		child.stderr.on("data", (chunk) => (output += chunk));
		const timer = setTimeout(() => child.kill(), 45_000);
		child.on("exit", (code) => {
			clearTimeout(timer);
			resolve({ code, output });
		});
	});
}

test("exits with a helpful message when required settings are missing", async () => {
	const { code, output } = await startServer({ DB_CONNECTION: "", JWT_SECRET: "" });
	expect(code).toBe(1);
	expect(output).toContain("Missing required environment variables: DB_CONNECTION, JWT_SECRET");
	expect(output).toContain("npm run demo");
	expect(output).not.toContain("Server running");
});

test("exits instead of serving requests when MongoDB is unreachable", async () => {
	const { code, output } = await startServer({
		DB_CONNECTION: "mongodb://127.0.0.1:1/unreachable?serverSelectionTimeoutMS=500",
		JWT_SECRET: "test-secret"
	});
	expect(code).toBe(1);
	expect(output).toContain("Could not connect to MongoDB, shutting down");
	expect(output).not.toContain("Server running");
});
