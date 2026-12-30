# RewindAI — YouTube Video Q&A with RAG

[![CI](https://github.com/Abhijeet0703/Youtube-Rag/actions/workflows/ci.yml/badge.svg)](https://github.com/Abhijeet0703/Youtube-Rag/actions/workflows/ci.yml)

RewindAI is a full-stack AI application that lets you have conversations with any YouTube video. Paste a video URL, and the system processes the transcript using a Retrieval-Augmented Generation (RAG) pipeline — enabling natural-language Q&A with timestamped, context-aware answers.

## Features

- **Streaming AI Responses** — Token-by-token answer delivery via Server-Sent Events (SSE), providing real-time feedback as the AI generates its response.
- **Embedded Video Player with Clickable Timestamps** — AI citations like `[Source: 2:45]` are clickable buttons that seek the embedded YouTube player to that exact moment.
- **Rich Markdown Rendering** — AI responses are rendered with full markdown support: bold, lists, code blocks, tables, and blockquotes via `react-markdown` + `remark-gfm`.
- **Semantic Response Caching** — Duplicate questions for the same video are served from MongoDB cache (with 24h TTL), saving API costs.
- **Rate Limiting** — In-memory sliding window rate limiter protects API endpoints from abuse (20 req/min for Q&A, 5 req/min for ingestion).
- **Chat Export** — Download your conversation as Markdown or copy to clipboard for sharing.
- **Error Boundaries & Retry Logic** — React error boundaries catch rendering crashes. API calls use exponential backoff (up to 3 retries) for transient failures.
- **Toast Notifications** — Non-intrusive feedback for video processing, cache hits, errors, and timestamp jumps.
- **Chat History** — Conversations are persisted per user and video. Resume any previous chat from the sidebar.
- **Follow-up Suggestions** — AI generates contextual follow-up questions after each answer.
- **Secure Authentication** — Google OAuth via NextAuth.js with session-based access control.
- **Duplicate Ingestion Prevention** — Videos already processed are detected and skipped, avoiding redundant API calls.

## Architecture

```
┌────────────┐     ┌──────────────────────────────────────────┐
│   Client    │     │              Next.js API Routes          │
│  (React)    │────▶│                                          │
│             │ SSE │  /api/ingest ─── YouTube Transcript      │
│  Markdown   │◀────│       │          (youtube-transcript)    │
│  Renderer   │     │       ▼                                  │
│             │     │    Pinecone  (integrated embedding)      │
│  Video      │     │       │       llama-text-embed-v2        │
│  Player     │     │  /api/ask ───── Pinecone ─── Gemini     │
│             │     │       │         (BM25 search) (generation)│
│  Toast      │     │       ▼                                  │
│  System     │     │    MongoDB ◀── Chat History + Cache      │
└────────────┘     └──────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Frontend | React 19, Tailwind CSS 4 |
| Authentication | NextAuth.js (Google OAuth) |
| AI Generation | Google Gemini API (gemini-3.5-flash-lite) |
| Embeddings | Pinecone Integrated Embedding (llama-text-embed-v2) |
| Vector Database | Pinecone (Documents API) |
| Database | MongoDB (Mongoose) |
| YouTube Transcripts | youtube-transcript |
| Testing | Vitest |
| CI/CD | GitHub Actions |
| Containerization | Docker (multi-stage build) |

## Getting Started

### Prerequisites

- Node.js 20+
- npm
- MongoDB Atlas account
- Pinecone account
- Google Cloud Platform account (for OAuth + Gemini API)

### Installation

```bash
git clone https://github.com/your-username/rewind-ai.git
cd rewind-ai
npm install
```

### Environment Variables

Create `.env.local` in the project root:

```env
# MongoDB
MONGODB_URI=

# NextAuth
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# AI & Vector DB
GEMINI_API_KEY=
PINECONE_API_KEY=
PINECONE_INDEX_NAME=rewind-ai
```

### Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Run with Docker

```bash
docker-compose up --build
```

### Run Tests

```bash
npm test            # single run
npm run test:watch  # watch mode
```

## API Endpoints

| Method | Endpoint | Description | Rate Limit |
|--------|----------|-------------|------------|
| POST | `/api/ingest` | Process a YouTube video transcript into Pinecone | 5/min |
| POST | `/api/ask` | Ask a question about a video (SSE streaming response) | 20/min |
| POST | `/api/history` | Fetch chat history for a specific video | — |
| GET | `/api/chats` | List all chat sessions for the current user | — |

## Obtaining API Keys

- **MONGODB_URI** — [MongoDB Atlas](https://www.mongodb.com/atlas) → Create cluster → Connect
- **NEXTAUTH_SECRET** — Run `openssl rand -base64 32`
- **GOOGLE_CLIENT_ID / SECRET** — [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services → Credentials. Add `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI.
- **GEMINI_API_KEY** — [Google AI Studio](https://aistudio.google.com/)
- **PINECONE_API_KEY / INDEX_NAME** — [Pinecone](https://www.pinecone.io/) → Create index with a `chunk_text` string field with Dense embedding enabled.

## Project Structure

```
├── app/
│   ├── api/
│   │   ├── ask/route.js          # Streaming Q&A endpoint
│   │   ├── ingest/route.js       # Video transcript ingestion
│   │   ├── auth/[...nextauth]/   # OAuth authentication
│   │   ├── chats/route.js        # Chat list endpoint
│   │   └── history/route.js      # Chat history endpoint
│   ├── dashboard/
│   │   ├── layout.jsx            # Dashboard layout with sidebar
│   │   └── page.jsx              # Dashboard page
│   ├── layout.jsx                # Root layout with providers
│   └── page.jsx                  # Landing page
├── components/
│   ├── ChatInterface.jsx         # Main chat UI with streaming
│   ├── MarkdownRenderer.jsx      # Markdown + timestamp rendering
│   ├── VideoPlayer.jsx           # Embedded YouTube player
│   ├── ErrorBoundary.jsx         # React error boundary
│   ├── ToastProvider.jsx         # Toast notification system
│   ├── ExportButton.jsx          # Chat export (MD / clipboard)
│   ├── Sidebar.jsx               # Chat history sidebar
│   ├── Navbar.jsx                # Navigation bar
│   ├── GradientBackground.jsx    # Visual background effect
│   └── Provider.jsx              # NextAuth session provider
├── lib/
│   ├── utils.js                  # Shared utility functions
│   ├── rate-limiter.js           # Sliding window rate limiter
│   ├── pinecone-api.js           # Pinecone Documents API client
│   └── youtube.js                # YouTube transcript fetcher
├── models/
│   ├── Users.js                  # User model
│   ├── Chats.js                  # Chat history model
│   ├── ResponseCache.js          # Response cache model (24h TTL)
│   └── VideoIngest.js            # Ingestion tracking model
├── config/
│   └── database.js               # MongoDB connection
├── __tests__/                    # Test suite
├── .github/workflows/ci.yml     # CI pipeline
├── Dockerfile                    # Multi-stage production build
└── docker-compose.yml            # Container orchestration
```

## License

MIT
