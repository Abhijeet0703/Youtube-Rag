'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Send, Loader2, Video, VideoOff } from 'lucide-react';
import MarkdownRenderer from '@/components/MarkdownRenderer';
import VideoPlayer from '@/components/VideoPlayer';
import ExportButton from '@/components/ExportButton';
import { useToast } from '@/components/ToastProvider';
import { parseTimestamp } from '@/lib/utils';

let msgIdCounter = 0;
const nextId = () => `msg-${Date.now()}-${++msgIdCounter}`;

const MAX_RETRIES = 3;

/**
 * Fetch wrapper with exponential backoff retry for transient failures.
 * Retries on network errors and 5xx responses. Does not retry 4xx.
 */
const fetchWithRetry = async (url, options, retries = MAX_RETRIES) => {
  let lastError;
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.ok || response.status < 500) return response;
      lastError = new Error(`Server error: ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (i < retries - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, i)));
    }
  }
  throw lastError;
};

/**
 * Main chat interface component.
 *
 * Features:
 * - Streaming AI responses via SSE
 * - Embedded YouTube player with clickable timestamp citations
 * - Markdown-rendered AI messages
 * - Chat export (Markdown / clipboard)
 * - Toast notifications for feedback
 * - Retry logic with exponential backoff
 */
const ChatInterface = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [currentVideoUrl, setCurrentVideoUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [showWelcome, setShowWelcome] = useState(true);
  const [showVideoPlayer, setShowVideoPlayer] = useState(false);

  const chatContainerRef = useRef(null);
  const playerRef = useRef(null);
  const toast = useToast();
  const searchParams = useSearchParams();

  // Load chat when navigating from sidebar history
  useEffect(() => {
    const videoUrl = searchParams.get('videoUrl');
    if (videoUrl) {
      const decodedUrl = decodeURIComponent(videoUrl);
      setCurrentVideoUrl(decodedUrl);
      setShowVideoPlayer(true);
      fetchHistory(decodedUrl);
    }
  }, [searchParams]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const isYouTubeUrl = (url) =>
    /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.?be)\/.+$/.test(url);

  /**
   * When a [Source: MM:SS] timestamp is clicked, seek the
   * embedded video player to that position.
   */
  const handleTimestampClick = useCallback(
    (timestamp) => {
      const seconds = parseTimestamp(timestamp);
      if (playerRef.current?.seekTo) {
        playerRef.current.seekTo(seconds);
        if (!showVideoPlayer) setShowVideoPlayer(true);
      }
      toast.info(`Jumping to ${timestamp}`);
    },
    [showVideoPlayer, toast]
  );

  /**
   * Fetch existing chat history for a video URL.
   */
  const fetchHistory = async (url) => {
    setIsLoading(true);
    setShowWelcome(false);
    // Retry up to 3 times — session may not be ready on initial page load
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch('/api/history', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoUrl: url }),
        });
        
        if (response.status === 401 && attempt < 2) {
          // Session not ready yet, wait and retry
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }
        
        if (!response.ok) throw new Error('Failed to fetch history.');
        const historyMessages = await response.json();

        if (historyMessages.length > 0) {
          setMessages(
            historyMessages.map((msg, index) => ({ ...msg, id: `hist-${index}` }))
          );
        } else {
          setMessages([
            {
              id: nextId(),
              sender: 'ai',
              text: 'This is a new chat for this video. Ask me anything!',
            },
          ]);
        }
        break; // success, stop retrying
      } catch (error) {
        if (attempt === 2) {
          toast.error('Could not load chat history.');
          setMessages([
            {
              id: nextId(),
              sender: 'ai',
              text: 'Could not load chat history. Try asking a new question.',
            },
          ]);
        }
      }
    }
    setIsLoading(false);
  };

  /**
   * Consume a streaming SSE response from /api/ask and
   * progressively update the AI message in state.
   */
  const streamAnswer = async (questionText) => {
    const aiMessageId = nextId();
    setStreamingMessageId(aiMessageId);
    setMessages((prev) => [...prev, { id: aiMessageId, sender: 'ai', text: '' }]);

    try {
      const response = await fetchWithRetry('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: questionText, videoUrl: currentVideoUrl }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to get an answer.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // SSE events are separated by double newlines
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const event of events) {
          const line = event.trim();
          if (!line.startsWith('data: ')) continue;

          try {
            const data = JSON.parse(line.slice(6));

            if (data.type === 'chunk') {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === aiMessageId
                    ? { ...msg, text: msg.text + data.text }
                    : msg
                )
              );
            } else if (data.type === 'done') {
              setSuggestions(data.suggestions || []);
              if (data.cached) toast.info('Loaded from cache');
            } else if (data.type === 'error') {
              throw new Error(data.message);
            }
          } catch (parseError) {
            // Re-throw application errors, ignore JSON parse failures
            if (parseError instanceof SyntaxError) continue;
            throw parseError;
          }
        }
      }
    } finally {
      setStreamingMessageId(null);
    }
  };

  /**
   * Handle sending a message — either a YouTube URL (triggers ingest)
   * or a question (triggers streaming Q&A).
   */
  const sendMessage = async (messageText) => {
    if (!messageText.trim() || isLoading) return;

    const isUrl = isYouTubeUrl(messageText);

    if (!isUrl) {
      setMessages((prev) => [
        ...prev,
        { id: nextId(), sender: 'user', text: messageText },
      ]);
    }

    setSuggestions([]);
    setShowWelcome(false);
    setIsLoading(true);

    try {
      if (isUrl) {
        setCurrentVideoUrl(messageText);
        setShowVideoPlayer(true);
        toast.info('Processing video transcript...');

        const ingestResponse = await fetchWithRetry('/api/ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: messageText }),
        });

        if (!ingestResponse.ok) {
          const err = await ingestResponse.json();
          throw new Error(err.error || 'Failed to ingest video.');
        }

        toast.success('Video processed successfully!');
        await fetchHistory(messageText);
      } else {
        if (!currentVideoUrl) {
          toast.error('Please provide a YouTube URL first.');
          throw new Error('Please provide a YouTube URL first.');
        }
        await streamAnswer(messageText);
      }
    } catch (error) {
      toast.error(error.message);
      setMessages((prev) => [
        ...prev,
        { id: nextId(), sender: 'ai', text: `Error: ${error.message}` },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
    setInput('');
  };

  const AIAvatar = () => (
    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex-shrink-0" />
  );

  const isBusy = isLoading || streamingMessageId !== null;

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ───────────────────────────────────────────────── */}
      <header className="flex justify-between items-center p-6 pb-4 border-b border-white/10">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">Video Analysis</h2>
          <p className="text-sm text-gray-400 truncate max-w-md">
            {currentVideoUrl || 'Chat with your video content'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <ExportButton messages={messages} videoUrl={currentVideoUrl} />
          {currentVideoUrl && (
            <button
              onClick={() => setShowVideoPlayer((prev) => !prev)}
              className="text-gray-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10"
              title={showVideoPlayer ? 'Hide video' : 'Show video'}
              aria-label={showVideoPlayer ? 'Hide video player' : 'Show video player'}
            >
              {showVideoPlayer ? <VideoOff size={18} /> : <Video size={18} />}
            </button>
          )}
        </div>
      </header>

      {/* ── Content: Chat + Video Player ─────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Chat area */}
        <div className="flex flex-col flex-1 min-w-0 p-6 pt-0">
          <div
            ref={chatContainerRef}
            className="flex-grow space-y-6 overflow-y-auto pt-6 pr-4"
          >
            {/* Welcome message */}
            {showWelcome && (
              <div className="flex items-start gap-4 justify-start">
                <AIAvatar />
                <div className="max-w-xl p-4 rounded-2xl bg-gray-800 text-gray-200 rounded-bl-none">
                  <p className="text-sm leading-relaxed">
                    Hello! Paste a YouTube video URL below to get started or select
                    a previous chat from the history panel.
                  </p>
                </div>
              </div>
            )}

            {/* Messages */}
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex items-start gap-4 ${
                  msg.sender === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.sender === 'ai' && <AIAvatar />}
                <div
                  className={`max-w-xl p-4 rounded-2xl ${
                    msg.sender === 'user'
                      ? 'bg-purple-600 text-white rounded-br-none'
                      : 'bg-gray-800 text-gray-200 rounded-bl-none'
                  }`}
                >
                  {msg.sender === 'ai' ? (
                    <div className="text-sm">
                      {msg.text ? (
                        <MarkdownRenderer
                          content={msg.text}
                          onTimestampClick={handleTimestampClick}
                        />
                      ) : (
                        <Loader2 className="animate-spin h-5 w-5 text-white" />
                      )}
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed">{msg.text}</p>
                  )}
                </div>
              </div>
            ))}

            {/* Loading indicator (non-streaming operations like ingest) */}
            {isLoading && !streamingMessageId && (
              <div className="flex items-start gap-4 justify-start">
                <AIAvatar />
                <div className="p-4 rounded-2xl bg-gray-800 rounded-bl-none">
                  <Loader2 className="animate-spin h-5 w-5 text-white" />
                </div>
              </div>
            )}
          </div>

          {/* Suggestion chips */}
          {suggestions.length > 0 && !isBusy && (
            <div className="flex flex-wrap gap-2 mt-4">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => sendMessage(s)}
                  className="bg-gray-800 text-sm text-purple-300 py-2 px-4 rounded-full hover:bg-purple-500 hover:text-white transition-colors"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <div className="mt-6">
            <form onSubmit={handleFormSubmit} className="relative">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Enter YouTube URL or ask a question..."
                className="w-full bg-gray-800 text-white rounded-lg py-3 pl-4 pr-12 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                disabled={isBusy}
                aria-label="Chat input"
              />
              <button
                type="submit"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-purple-500 transition-colors disabled:opacity-50"
                disabled={!input.trim() || isBusy}
                aria-label="Send message"
              >
                <Send size={20} />
              </button>
            </form>
          </div>
        </div>

        {/* Video player panel */}
        {showVideoPlayer && currentVideoUrl && (
          <div className="w-[400px] flex-shrink-0 p-4 border-l border-white/10 overflow-y-auto">
            <VideoPlayer
              videoUrl={currentVideoUrl}
              onClose={() => setShowVideoPlayer(false)}
              playerRef={playerRef}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatInterface;
