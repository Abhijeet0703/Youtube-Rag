import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { rateLimit } from '@/lib/rate-limiter';
import { extractVideoId, chunkTranscript } from '@/lib/utils';
import { fetchVideoData } from '@/lib/youtube';
import { upsertDocuments } from '@/lib/pinecone-api';
import { connectToDB } from '@/config/database';
import VideoIngest from '@/models/VideoIngest';
import { v4 as uuidv4 } from 'uuid';

/**
 * POST /api/ingest
 *
 * Fetches the transcript for a YouTube video, chunks it,
 * and upserts documents into Pinecone. Skips if already ingested.
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { success: withinLimit, resetIn } = rateLimit(
    `ingest:${session.user.id}`, 5, 60000
  );
  if (!withinLimit) {
    return NextResponse.json(
      { error: `Too many ingestion requests. Try again in ${resetIn}s.` },
      { status: 429 }
    );
  }

  const { url } = await request.json();
  if (!url) {
    return NextResponse.json({ error: 'YouTube URL is required' }, { status: 400 });
  }

  try {
    const videoId = extractVideoId(url);
    if (!videoId) {
      return NextResponse.json({ error: 'Invalid YouTube URL format.' }, { status: 400 });
    }

    await connectToDB();

    // Skip re-ingestion if video was already processed
    const existing = await VideoIngest.findOne({ videoUrl: url });
    if (existing) {
      console.log(`[Ingest] Video already ingested: ${url}, skipping.`);
      return NextResponse.json({ message: 'Video already processed.', cached: true });
    }

    const { title: videoTitle, author: channelName, segments } = await fetchVideoData(videoId);
    const chunks = chunkTranscript(segments);

    const batchSize = 10;
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      await upsertDocuments(
        batch.map((chunk) => ({
          _id: uuidv4(),
          chunk_text: chunk.text,
          videoUrl: url,
          startTime: chunk.startTime,
          endTime: chunk.endTime,
          videoTitle,
          channelName,
        }))
      );
    }

    // Record successful ingestion
    await VideoIngest.create({
      videoUrl: url,
      videoTitle,
      channelName,
      chunkCount: chunks.length,
    });

    console.log(`[Ingest] Successfully ingested ${chunks.length} chunks for: ${videoTitle}`);
    return NextResponse.json({ message: 'Transcript processed and stored successfully.' });
  } catch (error) {
    console.error('Full error in /api/ingest:', error);
    return NextResponse.json(
      { error: `Failed to process video: ${error.message}` },
      { status: 500 }
    );
  }
}
