export default {
	testEnvironment: "node",
	testPathIgnorePatterns: ["/node_modules/", "<rootDir>/dist/"],
	setupFiles: ["dotenv/config"],
	transform: {
		"^.+\\.[jt]sx?$": "babel-jest"
	},
	moduleNameMapper: {
		"^(\\.{1,2}/.*)\\.js$": "$1"
	}
};
