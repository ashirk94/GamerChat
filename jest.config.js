module.exports = {
	projects: [
		{
			displayName: 'client',
			testMatch: ['<rootDir>/client/src/**/*.test.{js,jsx,ts,tsx}'],
			setupFilesAfterEnv: ['<rootDir>/client/src/setupTests.ts'],
			testEnvironment: 'jest-environment-jsdom',
			transform: {
				'^.+\\.[jt]sx?$': 'babel-jest'
			},
			moduleNameMapper: {
				'\\.(css|less|scss|sass)$': 'identity-obj-proxy'
			},
			rootDir: '.',
			modulePaths: ['<rootDir>/client/src'],
			collectCoverageFrom: [
				'client/src/**/*.{js,jsx,ts,tsx}',
				'!client/src/main.tsx',
				'!client/src/**/*.d.ts',
				'!client/src/**/*.test.{js,jsx,ts,tsx}',
				'!client/src/tests/**/*'
			]
		},
		{
			displayName: 'server',
			testMatch: ['<rootDir>/server/**/*.test.{js,ts}'],
			testPathIgnorePatterns: ['/node_modules/', '<rootDir>/server/dist/'],
			testEnvironment: 'node',
			setupFiles: ['dotenv/config'],
			transform: {
				'^.+\\.[jt]sx?$': 'babel-jest'
			},
			moduleNameMapper: {
				'^(\\.{1,2}/.*)\\.js$': '$1'
			},
			rootDir: '.',
			collectCoverageFrom: [
				'server/**/*.ts',
				'!server/server.ts',
				'!server/dist/**',
				'!server/demo/**',
				'!server/**/*.d.ts',
				'!server/**/*.test.ts'
			]
		}
	],
	coverageDirectory: 'coverage',
	collectCoverage: true,
	coverageReporters: ['text', 'lcov', 'html']
};
