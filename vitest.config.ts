import { defineConfig } from "vitest/config";

// Server tests. The client has its own config in client/vite.config.ts.
export default defineConfig({
	test: {
		include: ["server/**/*.test.ts"],
		exclude: ["**/node_modules/**", "server/dist/**"],
		environment: "node",
		globals: true,
		testTimeout: 60_000,
		hookTimeout: 60_000,
		setupFiles: ["dotenv/config"],
		coverage: {
			provider: "v8",
			include: ["server/**/*.ts"],
			exclude: ["server/server.ts", "server/dist/**", "server/demo/**", "server/**/*.d.ts", "server/**/*.test.ts"],
			reporter: ["text", "lcov"]
		}
	}
});
