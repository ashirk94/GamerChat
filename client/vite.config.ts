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
		proxy: {
			"/api": {
				target: "http://localhost:4000",
				changeOrigin: true,
				secure: true
			}
		}
	},
	resolve: {
		alias: {
			"@": "/src"
		}
	}
});
