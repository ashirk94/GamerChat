import { createLogger, defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A browser tab closing or reloading drops its websocket mid-stream, which Vite
// reports as a scary "ws proxy socket error". It's harmless, so hide just those.
const logger = createLogger();
const logError = logger.error.bind(logger);
logger.error = (message, options) => {
	if (/ws proxy socket error/.test(message) && /ECONNRESET|ECONNABORTED|EPIPE/.test(message)) return;
	logError(message, options);
};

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
				target: "http://localhost:4000",
				changeOrigin: true,
				secure: true
			},
			// Real-time messages: the client connects same-origin, as it does in production
			"/socket.io": {
				target: "http://localhost:4000",
				changeOrigin: true,
				ws: true
			}
		}
	},
	resolve: {
		alias: {
			"@": "/src"
		}
	}
});
