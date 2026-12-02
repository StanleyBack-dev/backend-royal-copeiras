module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  globalSetup: "<rootDir>/../test/setup/create-database-extensions.js",
  testRegex: ".*\.spec\.ts$",
  transform: {
    "^.+\\.(t|j)s$": "ts-jest",
  },
  // The whole code; sonar-project.properties leaves out what has no logic.
  collectCoverageFrom: ["**/*.ts", "!**/*.spec.ts", "!database/migrations/**"],
  coverageDirectory: "../coverage",
  coverageReporters: ["lcov", "text-summary"],
  testEnvironment: "node",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^@modules/(.*)$": "<rootDir>/modules/$1",
    "^@common/(.*)$": "<rootDir>/common/$1",
  },
};
