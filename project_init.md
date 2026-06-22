# Project Initialization - AI RAG Consultant

## Prerequisites

Before starting, ensure you have:

- **Node.js** 20.x or later
- **npm** or **pnpm** (latest stable)
- **PostgreSQL** 16+
- **Qdrant** (cloud or self-hosted)
- **OpenRouter** API key

## Environment Setup

### 1. Clone and Install

```bash
cd ai-rag-consultant
npm install
```

### 2. Environment Variables

Create `.env.local` in project root:

```env
# OpenRouter - Get key from https://openrouter.ai/
OPENROUTER_API_KEY=your_openrouter_api_key

# PostgreSQL - Local or cloud instance
DATABASE_URL=postgresql://user:password@localhost:5432/rag_consultant

# Qdrant - Cloud or self-hosted
QDRANT_URL=https://your-qdrant-cloud.com
QDRANT_API_KEY=your_qdrant_api_key (if required)

# Optional
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Database Setup

```bash
# Push Prisma schema to database
npx prisma db push

# Verify connection
npx prisma studio
```

### 4. Qdrant Collection

The application will create the `document_chunks` collection automatically on first use. For manual setup:

```bash
# Using Qdrant client or dashboard
# Collection: document_chunks
# Vector size: 1536 (for gemini-2.5-flash-lite)
# Distance: Cosine
```

## Running the Application

### Development Mode

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### Production Build

```bash
npm run build
npm start
```

## Verify Setup

1. Upload a document (PDF, DOC, DOCX, TXT, or MD)
2. Wait for status to show "Ready"
3. Ask a question about the document
4. Verify streaming response

## Troubleshooting

### Database Connection Failed
- Verify PostgreSQL is running
- Check `DATABASE_URL` format


### Qdrant Connection Error
- Verify `QDRANT_URL` is accessible
- Check network/firewall settings
- Verify API key if required

### OpenRouter Error
- Verify API key is valid
- Check billing/subscription status
- Test key directly at openrouter.ai

### Document Parsing Fails
- Ensure file is not corrupted
- Check file size (max 50MB)
- For PDFs: try text-based format (not scanned images)
- For DOCX: ensure file is valid Word document

## Development Commands

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run start        # Start production server
npm run lint         # Run ESLint
npm run typecheck    # Run TypeScript checks
npx prisma studio    # Open Prisma admin
npx prisma migrate   # Run migrations
npx prisma generate  # Regenerate Prisma client
```

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend (React)                      │
│   UploadZone │ DocumentList │ ChatInterface │ Status        │
└─────────────────────────────┬───────────────────────────────┘
                               │ API
┌─────────────────────────────▼───────────────────────────────┐
│                     API Routes (Next.js)                     │
│   /api/upload │ /api/chat │ /api/documents │ /api/status     │
└─────────────────────────────┬───────────────────────────────┘
                               │
┌─────────────────────────────▼───────────────────────────────┐
│                      Services Layer                          │
│  Document │ Vector │ Embedding │ LLM │ Parser │ Storage    │
└─────────────────────────────┬───────────────────────────────┘
                               │
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
        ▼                     ▼                     ▼
   PostgreSQL              Qdrant              File Storage
   (metadata)          (embeddings)          (uploads/)
```

## Supported File Types

| Format | MIME Type | Parser |
|--------|-----------|--------|
| PDF | application/pdf | pdf-parse |
| Plain Text | text/plain | Node.js buffer |
| Markdown | text/markdown | Node.js buffer |
| Word (.doc) | application/msword | mammoth |
| Word (.docx) | application/vnd.openxmlformats-officedocument.wordprocessingml.document | mammoth |