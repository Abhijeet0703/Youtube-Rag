/**
 * YouTube transcript and metadata fetcher.
 *
 * Uses:
 * - youtube-transcript package for reliable transcript fetching
 *   (handles consent pages, format changes, etc.)
 * - YouTube oEmbed API for video metadata (title, author)
 *   which is officially supported and requires no API key.
 */

import { YoutubeTranscript } from 'youtube-transcript';

/**
 * Fetch video metadata (title, channel) and transcript segments.
 *
 * @param {string} videoId - YouTube video ID
 * @returns {Promise<{ title: string, author: string, segments: Array<{ text: string, start_ms: number }> }>}
 */
export async function fetchVideoData(videoId) {
  // 1. Fetch metadata via YouTube oEmbed API (reliable, no auth)
  const metaResponse = await fetch(
    `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
  );

  if (!metaResponse.ok) {
    throw new Error('Could not fetch video metadata. The video may be private or unavailable.');
  }

  const meta = await metaResponse.json();

  // 2. Fetch transcript via youtube-transcript package (prefer English)
  let transcriptItems;
  try {
    // Try English first, then fall back to any available language
    try {
      transcriptItems = await YoutubeTranscript.fetchTranscript(videoId, { lang: 'en' });
    } catch {
      transcriptItems = await YoutubeTranscript.fetchTranscript(videoId);
    }
  } catch (error) {
    throw new Error(
      `Could not fetch transcript: ${error.message}. Make sure the video has subtitles (CC) enabled.`
    );
  }

  if (!transcriptItems || transcriptItems.length === 0) {
    throw new Error(
      'No transcript available for this video. Try a video with subtitles (CC) enabled.'
    );
  }

  // 3. Map to our segment format
  const segments = transcriptItems.map((item) => ({
    text: item.text,
    start_ms: item.offset, // offset is in milliseconds
  }));

  return {
    title: meta.title,
    author: meta.author_name,
    segments,
  };
}
