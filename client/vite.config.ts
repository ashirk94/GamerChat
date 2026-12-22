import { createLogger } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// A browser tab closing or reloading drops its websocket mid-stream, which Vite
// reports as a scary "ws proxy socket error". It's harmless, so hide just those.
const logger = createLogger();
const logError = logger.error.bind(logger);
logger.error = (message, options) => {
	if (/ws proxy socket error/.test(message) && /ECONNRESET|ECONNABORTED|EPIPE/.test(message)) return;
	logError(message, options);
};

const apiTarget = `http://localhost:${process.env.API_PORT || 4000}`;

// https://vitejs.dev/config/
export default defineConfig({
	customLogger: logger,
	plugins: [react()],
	build: {
		outDir: "dist"
	},
	server: {
		port: Number(process.env.PORT) || 3000,
		proxy: {
			"/api": {
				target: apiTarget,
				changeOrigin: true,
				secure: true
			},
			// Real-time messages: the client connects same-origin, as it does in production
			"/socket.io": {
				target: apiTarget,
				changeOrigin: true,
				ws: true
			}
		}
	},
	resolve: {
		alias: {
			"@": "/src"
		}
	},
	test: {
		globals: true,
		environment: "jsdom",
		setupFiles: ["./src/setupTests.ts"],
		include: ["src/**/*.test.{ts,tsx}"],
		coverage: {
			provider: "v8",
			include: ["src/**/*.{ts,tsx}"],
			exclude: ["src/main.tsx", "src/**/*.d.ts", "src/tests/**"]
		}
	}
});
