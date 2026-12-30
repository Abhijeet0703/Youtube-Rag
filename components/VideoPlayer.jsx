'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Minimize2, Maximize2 } from 'lucide-react';

/**
 * Extract YouTube video ID from a URL.
 */
const getVideoId = (url) => {
  try {
    const urlObj = new URL(url);
    if (urlObj.hostname === 'youtu.be') return urlObj.pathname.slice(1);
    if (urlObj.hostname.includes('youtube.com')) {
      if (urlObj.pathname.startsWith('/embed/')) return urlObj.pathname.split('/')[2];
      return urlObj.searchParams.get('v');
    }
  } catch {}
  return null;
};

/**
 * Embedded YouTube player with:
 * - Seekable timestamps via postMessage API
 * - Minimize/maximize/close controls
 * - Responsive 16:9 aspect ratio
 */
const VideoPlayer = ({ videoUrl, onClose, playerRef }) => {
  const [isMinimized, setIsMinimized] = useState(false);
  const iframeRef = useRef(null);
  const videoId = getVideoId(videoUrl);

  // Expose seekTo function to parent via playerRef
  useEffect(() => {
    if (playerRef) {
      playerRef.current = {
        seekTo: (seconds) => {
          if (iframeRef.current?.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              JSON.stringify({
                event: 'command',
                func: 'seekTo',
                args: [seconds, true],
              }),
              '*'
            );
          }
        },
      };
    }

    return () => {
      if (playerRef) playerRef.current = null;
    };
  }, [playerRef]);

  if (!videoId) return null;

  if (isMinimized) {
    return (
      <div className="bg-gray-900/80 backdrop-blur-sm border border-white/10 rounded-lg p-3 flex items-center gap-3">
        <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
        <span className="text-sm text-gray-300 truncate flex-1">Video loaded</span>
        <button
          onClick={() => setIsMinimized(false)}
          className="text-gray-400 hover:text-white transition-colors"
          aria-label="Maximize video player"
        >
          <Maximize2 size={16} />
        </button>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-white transition-colors"
          aria-label="Close video player"
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="bg-gray-900/50 backdrop-blur-sm border border-white/10 rounded-xl overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
        <span className="text-xs text-gray-400 font-medium">Video Player</span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMinimized(true)}
            className="text-gray-400 hover:text-white transition-colors"
            aria-label="Minimize video player"
          >
            <Minimize2 size={14} />
          </button>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
            aria-label="Close video player"
          >
            <X size={14} />
          </button>
        </div>
      </div>
      <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
        <iframe
          ref={iframeRef}
          src={`https://www.youtube.com/embed/${videoId}?enablejsapi=1&origin=${typeof window !== 'undefined' ? window.location.origin : ''}`}
          className="absolute top-0 left-0 w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          title="YouTube Video Player"
        />
      </div>
    </div>
  );
};

export default VideoPlayer;
