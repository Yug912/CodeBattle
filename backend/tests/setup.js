// Runs before every test file and before src/config/env.js is imported, so these win over .env
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.INTERNAL_KEY = 'test-internal-key';
process.env.JUDGE_MODE = process.env.TEST_JUDGE_MODE ?? 'local';
process.env.MONGO_URI = process.env.TEST_MONGO_URI ?? 'mongodb://127.0.0.1:27017/codebattle_test';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
