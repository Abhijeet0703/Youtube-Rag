'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Parses text to find [Source: MM:SS] timestamp citations
 * and converts them into clickable buttons.
 */
const TimestampText = ({ text, onTimestampClick }) => {
  if (!onTimestampClick || typeof text !== 'string') return text;

  const parts = text.split(/(\[Source:\s*\d+:\d+\])/g);

  return parts.map((part, i) => {
    const match = part.match(/\[Source:\s*(\d+:\d+)\]/);
    if (match) {
      const timestamp = match[1];
      return (
        <button
          key={i}
          onClick={() => onTimestampClick(timestamp)}
          className="inline-flex items-center gap-1 text-purple-400 hover:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 px-1.5 py-0.5 rounded text-xs font-mono transition-colors cursor-pointer"
          title={`Jump to ${timestamp}`}
        >
          ▶ {timestamp}
        </button>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

/**
 * Processes children of a markdown element to replace
 * timestamp patterns with clickable buttons.
 */
const processChildren = (children, onTimestampClick) => {
  if (!children) return children;

  if (typeof children === 'string') {
    return <TimestampText text={children} onTimestampClick={onTimestampClick} />;
  }

  if (Array.isArray(children)) {
    return children.map((child, i) =>
      typeof child === 'string' ? (
        <TimestampText key={i} text={child} onTimestampClick={onTimestampClick} />
      ) : (
        child
      )
    );
  }

  return children;
};

/**
 * Renders AI response text as formatted markdown with:
 * - GitHub Flavored Markdown (tables, strikethrough, etc.)
 * - Clickable timestamp citations [Source: MM:SS]
 * - Styled headings, lists, code blocks, and blockquotes
 */
const MarkdownRenderer = ({ content, onTimestampClick }) => {
  if (!content) return null;

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        p: ({ children }) => (
          <p className="mb-2 last:mb-0 leading-relaxed">
            {processChildren(children, onTimestampClick)}
          </p>
        ),
        strong: ({ children }) => (
          <strong className="font-semibold text-white">{children}</strong>
        ),
        em: ({ children }) => (
          <em className="italic text-gray-300">{children}</em>
        ),
        h1: ({ children }) => (
          <h1 className="text-lg font-bold mb-2 text-white">{children}</h1>
        ),
        h2: ({ children }) => (
          <h2 className="text-base font-bold mb-2 text-white">{children}</h2>
        ),
        h3: ({ children }) => (
          <h3 className="text-sm font-bold mb-1 text-white">{children}</h3>
        ),
        ul: ({ children }) => (
          <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>
        ),
        ol: ({ children }) => (
          <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>
        ),
        li: ({ children }) => (
          <li className="text-sm leading-relaxed">
            {processChildren(children, onTimestampClick)}
          </li>
        ),
        pre: ({ children }) => (
          <div className="bg-black/50 p-3 rounded-lg overflow-x-auto mb-2">
            {children}
          </div>
        ),
        code: ({ className, children }) => {
          // Code blocks have a className like "language-js"
          const isBlock = className?.startsWith('language-');
          if (isBlock) {
            return (
              <code className="text-xs font-mono text-gray-300 block whitespace-pre">
                {children}
              </code>
            );
          }
          return (
            <code className="bg-white/10 px-1.5 py-0.5 rounded text-xs font-mono text-purple-300">
              {children}
            </code>
          );
        },
        blockquote: ({ children }) => (
          <blockquote className="border-l-2 border-purple-500 pl-3 my-2 text-gray-400 italic">
            {children}
          </blockquote>
        ),
        a: ({ href, children }) => (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-purple-400 hover:text-purple-300 underline"
          >
            {children}
          </a>
        ),
        table: ({ children }) => (
          <div className="overflow-x-auto mb-2">
            <table className="min-w-full text-xs border border-white/10 rounded">
              {children}
            </table>
          </div>
        ),
        th: ({ children }) => (
          <th className="px-3 py-2 bg-white/5 text-left font-semibold border-b border-white/10">
            {children}
          </th>
        ),
        td: ({ children }) => (
          <td className="px-3 py-2 border-b border-white/5">{children}</td>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
};

export default MarkdownRenderer;
