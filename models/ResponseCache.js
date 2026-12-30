import { Schema, model, models } from 'mongoose';

/**
 * ResponseCache stores previously generated AI answers to avoid
 * redundant Pinecone queries and Gemini API calls for identical questions.
 * Entries auto-expire after 24 hours via MongoDB TTL index.
 */
const ResponseCacheSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  videoUrl: {
    type: String,
    required: true,
  },
  question: {
    type: String,
    required: true,
  },
  answer: {
    type: String,
    required: true,
  },
  suggestions: [
    {
      type: String,
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 86400, // TTL: auto-delete after 24 hours
  },
});

// Compound index for fast cache lookups
ResponseCacheSchema.index({ userId: 1, videoUrl: 1, question: 1 });

const ResponseCache =
  models.ResponseCache || model('ResponseCache', ResponseCacheSchema);

export default ResponseCache;
