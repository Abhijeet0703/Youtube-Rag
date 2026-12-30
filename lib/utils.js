/**
 * Shared utility functions used across server and client code.
 * Extracted for testability and reuse.
 */

/**
 * Extract YouTube video ID from various URL formats.
 * Supports youtube.com/watch?v=, youtu.be/, and youtube.com/embed/ URLs.
 * @param {string} url
 * @returns {string|null}
 */
export const extractVideoId = (url) => {
  try {
    const urlObj = new URL(url);
    if (urlObj.hostname === 'youtu.be') return urlObj.pathname.slice(1);
    if (urlObj.hostname.includes('youtube.com')) {
      // Handle /embed/VIDEO_ID format
      if (urlObj.pathname.startsWith('/embed/')) return urlObj.pathname.split('/')[2];
      return urlObj.searchParams.get('v');
    }
  } catch (error) {
    console.error('Invalid URL:', error);
  }
  return null;
};

/**
 * Format milliseconds to a human-readable MM:SS or H:MM:SS string.
 * @param {number} ms - Time in milliseconds
 * @returns {string}
 */
export const formatTime = (ms) => {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

/**
 * Chunk transcript segments into ~1000 character pieces with timestamps.
 * Each chunk preserves the start and end timestamps from the original segments.
 * @param {Array} segments - Transcript segments with snippet.text and start_ms
 * @returns {Array<{text: string, startTime: string, endTime: string}>}
 */
export const chunkTranscript = (segments) => {
  const chunks = [];
  let currentText = '';
  let chunkStartTime = null;
  let chunkEndTime = null;

  for (const item of segments) {
    // Support both youtubei.js format (snippet.text) and direct format (text)
    const text = item.snippet?.text || item.text || '';

    if (chunkStartTime === null) {
      chunkStartTime = item.start_ms;
    }

    if (currentText.length + text.length > 1000) {
      chunks.push({
        text: currentText.trim(),
        startTime: formatTime(chunkStartTime),
        endTime: formatTime(chunkEndTime),
      });
      currentText = '';
      chunkStartTime = item.start_ms;
    }

    currentText += text + ' ';
    chunkEndTime = item.start_ms;
  }

  if (currentText.trim()) {
    chunks.push({
      text: currentText.trim(),
      startTime: formatTime(chunkStartTime),
      endTime: formatTime(chunkEndTime),
    });
  }

  return chunks;
};

/**
 * Parse a timestamp string (MM:SS or H:MM:SS) into total seconds.
 * @param {string} timestamp - Format "MM:SS" or "H:MM:SS"
 * @returns {number} Total seconds
 */
export const parseTimestamp = (timestamp) => {
  const parts = timestamp.split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
};
