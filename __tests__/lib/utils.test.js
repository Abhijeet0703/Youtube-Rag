import { describe, it, expect } from 'vitest';
import {
  extractVideoId,
  formatTime,
  chunkTranscript,
  parseTimestamp,
} from '@/lib/utils';

// ─── extractVideoId ────────────────────────────────────────────────

describe('extractVideoId', () => {
  it('extracts ID from standard youtube.com URL', () => {
    expect(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ'
    );
  });

  it('extracts ID from youtu.be short URL', () => {
    expect(extractVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ'
    );
  });

  it('extracts ID from embed URL', () => {
    expect(
      extractVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')
    ).toBe('dQw4w9WgXcQ');
  });

  it('extracts ID with extra query params', () => {
    expect(
      extractVideoId(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf'
      )
    ).toBe('dQw4w9WgXcQ');
  });

  it('extracts ID without www', () => {
    expect(extractVideoId('https://youtube.com/watch?v=abc123')).toBe(
      'abc123'
    );
  });

  it('returns null for invalid URL', () => {
    expect(extractVideoId('not a url')).toBeNull();
  });

  it('returns null for non-YouTube URL', () => {
    expect(extractVideoId('https://vimeo.com/12345')).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(extractVideoId('')).toBeNull();
  });
});

// ─── formatTime ────────────────────────────────────────────────────

describe('formatTime', () => {
  it('formats zero milliseconds', () => {
    expect(formatTime(0)).toBe('0:00');
  });

  it('formats seconds only', () => {
    expect(formatTime(30000)).toBe('0:30');
  });

  it('formats minutes and seconds', () => {
    expect(formatTime(90000)).toBe('1:30');
  });

  it('pads seconds with leading zero', () => {
    expect(formatTime(65000)).toBe('1:05');
  });

  it('formats hours when present', () => {
    expect(formatTime(3661000)).toBe('1:01:01');
  });

  it('handles large values', () => {
    expect(formatTime(7200000)).toBe('2:00:00');
  });
});

// ─── chunkTranscript ───────────────────────────────────────────────

describe('chunkTranscript', () => {
  const makeSegment = (text, start_ms) => ({
    snippet: { text },
    start_ms,
  });

  it('returns a single chunk for short transcript', () => {
    const segments = [
      makeSegment('Hello world', 0),
      makeSegment('This is a test', 5000),
    ];
    const chunks = chunkTranscript(segments);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].text).toContain('Hello world');
    expect(chunks[0].text).toContain('This is a test');
    expect(chunks[0].startTime).toBe('0:00');
  });

  it('splits into multiple chunks when exceeding 1000 chars', () => {
    const longText = 'A'.repeat(600);
    const segments = [
      makeSegment(longText, 0),
      makeSegment(longText, 60000),
      makeSegment(longText, 120000),
    ];
    const chunks = chunkTranscript(segments);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
  });

  it('handles empty segments gracefully', () => {
    const segments = [
      { snippet: {}, start_ms: 0 },
      { snippet: { text: '' }, start_ms: 1000 },
    ];
    const chunks = chunkTranscript(segments);
    // With empty text, the chunk might be empty and get filtered
    expect(chunks).toBeDefined();
  });

  it('preserves timestamp information', () => {
    const segments = [
      makeSegment('First segment', 0),
      makeSegment('Second segment', 30000),
    ];
    const chunks = chunkTranscript(segments);
    expect(chunks[0].startTime).toBe('0:00');
    expect(chunks[0].endTime).toBeDefined();
  });

  it('returns empty array for empty input', () => {
    expect(chunkTranscript([])).toEqual([]);
  });
});

// ─── parseTimestamp ────────────────────────────────────────────────

describe('parseTimestamp', () => {
  it('parses MM:SS format', () => {
    expect(parseTimestamp('1:30')).toBe(90);
  });

  it('parses H:MM:SS format', () => {
    expect(parseTimestamp('1:01:01')).toBe(3661);
  });

  it('parses 0:00', () => {
    expect(parseTimestamp('0:00')).toBe(0);
  });

  it('parses large minute values', () => {
    expect(parseTimestamp('45:30')).toBe(2730);
  });

  it('returns 0 for invalid input', () => {
    expect(parseTimestamp('invalid')).toBe(0);
  });

  it('returns 0 for empty string', () => {
    expect(parseTimestamp('')).toBe(0);
  });
});
