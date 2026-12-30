'use client';

import { useState } from 'react';
import { Download, FileText, Copy, Check } from 'lucide-react';

/**
 * Export button with dropdown menu for downloading chat
 * as Markdown or copying to clipboard.
 */
const ExportButton = ({ messages, videoUrl }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const generateMarkdown = () => {
    let md = `# RewindAI Chat Export\n\n`;
    md += `**Video:** ${videoUrl}\n`;
    md += `**Exported:** ${new Date().toLocaleString()}\n\n`;
    md += `---\n\n`;

    for (const msg of messages) {
      if (msg.sender === 'user') {
        md += `### 🧑 You\n\n${msg.text}\n\n`;
      } else {
        md += `### 🤖 RewindAI\n\n${msg.text}\n\n`;
      }
    }

    return md;
  };

  const downloadMarkdown = () => {
    const md = generateMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `rewindai-chat-${Date.now()}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setIsOpen(false);
  };

  const copyToClipboard = async () => {
    try {
      const md = generateMarkdown();
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = generateMarkdown();
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!messages || messages.length === 0) return null;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="text-gray-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-white/10"
        title="Export chat"
        aria-label="Export chat"
        aria-expanded={isOpen}
      >
        <Download size={18} />
      </button>

      {isOpen && (
        <>
          {/* Backdrop to close dropdown */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 top-full mt-2 z-50 bg-gray-900 border border-white/10 rounded-lg shadow-xl py-1 min-w-[200px]">
            <button
              onClick={downloadMarkdown}
              className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <FileText size={16} />
              Download as Markdown
            </button>
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              {copied ? (
                <Check size={16} className="text-green-400" />
              ) : (
                <Copy size={16} />
              )}
              {copied ? 'Copied!' : 'Copy to Clipboard'}
            </button>
          </div>
        </>
      )}
    </div>
  );
};

export default ExportButton;
