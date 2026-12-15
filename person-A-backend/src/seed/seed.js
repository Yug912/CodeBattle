import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { connectDB } from '../config/db.js';
import { Problem } from '../models/Problem.js';
import { buildProblemDocs } from './problems.js';

await connectDB();
const docs = buildProblemDocs();
for (const { visibility, ...doc } of docs) {
  // visibility only on first insert: a released weekly problem must not be hidden again by a re-seed
  await Problem.updateOne({ slug: doc.slug }, { $set: doc, $setOnInsert: { visibility: visibility ?? 'public' } }, { upsert: true });
  logger.info({ slug: doc.slug, hidden: doc.hiddenTests.length }, 'seeded problem');
}
await mongoose.disconnect();
logger.info('seed done');
