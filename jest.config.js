module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  globalSetup: "<rootDir>/../test/setup/create-database-extensions.js",
  testRegex: ".*\.spec\.ts$",
  transform: {
    "^.+\\.(t|j)s$": "ts-jest",
  },
  collectCoverageFrom: [
    "**/modules/customers/**/*.(t|j)s",
    "!**/node_modules/**",
  ],
  coverageDirectory: "../coverage",
  testEnvironment: "node",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
    "^@modules/(.*)$": "<rootDir>/modules/$1",
    "^@common/(.*)$": "<rootDir>/common/$1",
  },
};
