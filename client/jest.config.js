export default {
	setupFilesAfterEnv: ["<rootDir>/src/setupTests.ts"],
	testEnvironment: "jest-environment-jsdom",
	transform: {
		"^.+\\.[jt]sx?$": "babel-jest"
	},
	moduleNameMapper: {
		"\\.(css|less|scss|sass)$": "identity-obj-proxy"
	}
};
