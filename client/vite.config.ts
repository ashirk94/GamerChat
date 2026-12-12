import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
	plugins: [react()],
	build: {
		outDir: "dist"
	},
	server: {
		port: Number(process.env.PORT) || 3000,
		open: true, // opens the browser on any OS (replaces the Windows-only `start` command)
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
