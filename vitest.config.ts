import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globals: false,
    // Force test mode and pin sensitive env. dotenv.config() only fills in
    // vars that aren't already set, so values declared here win even when a
    // real .env exists at the project root.
    env: {
      NODE_ENV: 'test',
      SESSION_SECRET: 'test-secret',
      LOG_LEVEL: 'silent',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/b2b-mailer-test',
    },
    pool: 'forks',
  },
});
