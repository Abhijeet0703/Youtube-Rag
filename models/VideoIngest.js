import { Schema, model, models } from 'mongoose';

/**
 * Tracks which videos have been successfully ingested into Pinecone.
 * Prevents redundant re-ingestion and avoids Pinecone freshness delays.
 */
const VideoIngestSchema = new Schema({
  videoUrl: {
    type: String,
    required: true,
    unique: true,
  },
  videoTitle: String,
  channelName: String,
  chunkCount: Number,
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const VideoIngest = models.VideoIngest || model('VideoIngest', VideoIngestSchema);

export default VideoIngest;
