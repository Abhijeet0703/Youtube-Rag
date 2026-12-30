import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { rateLimit } from '@/lib/rate-limiter';
import { searchDocuments } from '@/lib/pinecone-api';
import { connectToDB } from '@/config/database';
import Chat from '@/models/Chats';
import ResponseCache from '@/models/ResponseCache';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const generativeModel = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

/**
 * POST /api/ask
 *
 * Searches Pinecone with text (integrated embedding),
 * retrieves relevant transcript chunks, and streams
 * a Gemini-generated answer via SSE.
 */
export async function POST(request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { success: withinLimit, resetIn } = rateLimit(session.user.id, 20, 60000);
  if (!withinLimit) {
    return NextResponse.json(
      { error: `Too many requests. Try again in ${resetIn}s.` },
      { status: 429 }
    );
  }

  const { question, videoUrl } = await request.json();
  if (!question || !videoUrl) {
    return NextResponse.json(
      { error: 'Question and video URL are required' },
      { status: 400 }
    );
  }

  try {
    await connectToDB();

    // ── Cache check ──────────────────────────────────────────────────
    const normalizedQuestion = question.toLowerCase().trim();
    const cached = await ResponseCache.findOne({
      userId: session.user.id,
      videoUrl,
      question: normalizedQuestion,
    });

    if (cached) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text: cached.answer })}\n\n`)
          );
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: 'done', suggestions: cached.suggestions, cached: true })}\n\n`
            )
          );
          controller.close();
        },
      });
      return new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
      });
    }

    // ── Search Pinecone with retry (documents may need a moment to index) ─
    let hits = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      hits = await searchDocuments(
        question, 20,
        { videoUrl: { $eq: videoUrl } }
      );
      if (hits.length > 0) break;
      if (attempt < 2) {
        console.log(`[Ask] No hits on attempt ${attempt + 1}, waiting 5s for indexing...`);
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }

    if (hits.length === 0) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'chunk',
                text: "I couldn't find any information for that video. Please make sure the video has been ingested first.",
              })}\n\n`
            )
          );
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'done', suggestions: [] })}\n\n`)
          );
          controller.close();
        },
      });
      return new Response(stream, {
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
      });
    }

    // ── Build prompt ─────────────────────────────────────────────────
    const firstHit = hits[0];
    const videoTitle = firstHit.videoTitle || firstHit.fields?.videoTitle || 'N/A';
    const channelName = firstHit.channelName || firstHit.fields?.channelName || 'N/A';

    const contextWithTimestamps = hits
      .map((hit) => {
        const text = hit.chunk_text || hit.fields?.chunk_text || '';
        const time = hit.startTime || hit.fields?.startTime || '0:00';
        return `[Source: ${time}] ${text}`;
      })
      .join('\n\n');

    const prompt = `
      You are RewindAI, an expert AI analyst. Your mission is to provide a clear, detailed, and synthesized answer to the user's question by using the provided video metadata and transcript context.

      **VIDEO METADATA:**
      - Title: ${videoTitle}
      - Channel: ${channelName}

      **CRITICAL DIRECTIVES:**
      1.  Use the Video Metadata to answer questions about the video itself (e.g., title, speaker, channel).
      2.  Use the Transcript Context to answer questions about the video's content.
      3.  **DO NOT** mention the words "transcript," "snippets," or "context." Your response should sound as if you have watched the video.
      4.  Synthesize information to create a fluid, well-written response.
      5.  Cite your sources naturally. When you state a specific fact from the transcript, cite its timestamp at the end of that sentence, like this: [Source: MM:SS].
      
      **TRANSCRIPT CONTEXT:**
      ---
      ${contextWithTimestamps}
      ---
      
      **QUESTION:**
      ${question}
      
      **ANSWER:**
    `;

    // ── Stream response via SSE ──────────────────────────────────────
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          let fullAnswer = '';

          const result = await generativeModel.generateContentStream(prompt);
          for await (const chunk of result.stream) {
            const text = chunk.text();
            fullAnswer += text;
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'chunk', text })}\n\n`)
            );
          }

          // Generate follow-up suggestions
          const suggestionsPrompt = `
            Based on the provided context and answer, suggest 3 relevant follow-up questions.
            Return ONLY a valid JSON array of strings, like this: ["Question 1?", "Question 2?", "Question 3?"].
            CONTEXT:---${contextWithTimestamps}---
            ANSWER: ${fullAnswer}
            FOLLOW-UP QUESTIONS:
          `;
          const suggestionsResult = await generativeModel.generateContent(suggestionsPrompt);
          const suggestionsText = suggestionsResult.response.text();
          let suggestions = [];
          try {
            const jsonMatch = suggestionsText.match(/\[(.*?)\]/s);
            if (jsonMatch) suggestions = JSON.parse(jsonMatch[0]);
          } catch {}

          // Persist chat history
          let chat = await Chat.findOne({ userId: session.user.id, videoUrl });
          if (!chat) chat = new Chat({ userId: session.user.id, videoUrl, messages: [] });
          chat.messages.push({ sender: 'user', text: question });
          chat.messages.push({ sender: 'ai', text: fullAnswer });
          await chat.save();

          // Cache the response
          await ResponseCache.create({
            userId: session.user.id,
            videoUrl,
            question: normalizedQuestion,
            answer: fullAnswer,
            suggestions,
          });

          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'done', suggestions })}\n\n`)
          );
          controller.close();
        } catch (error) {
          console.error('Streaming error:', error);
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`)
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' },
    });
  } catch (error) {
    console.error('Error in /api/ask:', error);
    return NextResponse.json({ error: 'Failed to process question.' }, { status: 500 });
  }
}
