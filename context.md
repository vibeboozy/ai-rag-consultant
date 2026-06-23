# RAG System - Context Document

## Project Overview
A Retrieval-Augmented Generation (RAG) system that allows users to upload documents (e.g., multi-page equipment manuals) and ask questions about them in a conversational interface.

## Tech Stack

### Core Technologies
- **Language**: TypeScript (latest stable)
- **Frontend**: React 19+ with App Router
- **Framework**: Next.js 15+ (stable)
- **Vector Database**: Qdrant (for semantic search and document embeddings)
- **File Storage**: PostgreSQL (or MinIO for S3-compatible object storage)
- **AI Model**: Best free model from OpenRouter.ai (currently: `google/gemini-2.5-flash-lite` or similar free tier model)

### Key Libraries
- `@qdrant/js-client-rest` - Qdrant client
- `pdf-parse` / `@react-pdf/renderer` - PDF processing
- `langchain` or `ai` (Vercel) - AI orchestration
- `openai` - OpenAI-compatible API for OpenRouter
- `prisma` - ORM for PostgreSQL
- `zustand` or `jotai` - State management
- `shadcn/ui` or `radix-ui` - UI components
- `tailwindcss` - Styling

### Infrastructure
- **Database**: PostgreSQL 16+
- **Vector DB**: Qdrant (self-hosted or cloud)
- **File Storage**: Local filesystem with PostgreSQL metadata OR S3-compatible storage

## Architecture Principles

### 1. Single-Page Application
- All functionality on one page: file upload, processing status, chat interface
- Modal dialogs for settings/configuration
- No page navigation required

### 2. Modular Architecture
```
┌─────────────────────────────────────────────────────────┐
│                    UI Layer (React)                      │
├─────────────────────────────────────────────────────────┤
│                  API Routes (Next.js)                    │
├──────────────────┬──────────────────┬──────────────────┤
│  Document Service │  Chat Service    │  Vector Service   │
├──────────────────┴──────────────────┴──────────────────┤
│              Business Logic Layer                        │
├─────────────────────────────────────────────────────────┤
│   PostgreSQL    │   Qdrant   │   File Storage           │
└─────────────────────────────────────────────────────────┘
```

### 3. Data Flow
1. User uploads file → File saved to storage, metadata to PostgreSQL
2. Background job: Parse document, chunk text, generate embeddings
3. Embeddings stored in Qdrant with reference to document ID
4. User sends message → Query embedded → Relevant chunks retrieved from Qdrant
5. Retrieved chunks + query → LLM → Response returned to user

### 4. Design Principles
- **Minimalist**: Clean lines, ample whitespace, focused content
- **Youthful**: Modern color palette, smooth animations, rounded corners
- **Functional**: Every element has purpose, intuitive UX
- **Fast**: Optimistic UI updates, streaming responses

## Goals
1. [x] Upload PDF/document files
2. [x] Automatic document parsing and chunking
3. [x] Semantic search using Qdrant
4. [x] Conversational chat interface
5. [x] Context-aware responses based on uploaded documents
6. [x] Processing status indicators
7. [x] Single-page, responsive design
8. [x] Configurable chunking strategies (fixed size with overlap, AI-powered semantic chunking)

## Chunking Strategies

### Fixed Size (Default)
- Splits text at fixed character intervals
- Uses natural breakpoints (periods, newlines, spaces) to avoid cutting mid-sentence
- Configurable chunk size (100-10000 characters, recommended: 1000)
- Configurable overlap (0-1000 characters, recommended: 100)
- `chunkSize` and `chunkOverlap` stored in database only for this strategy
- Best for: Uniform, structured documents, code, technical specs

### Semantic (AI-Powered)
- Uses LLM to analyze document structure and identify logical boundaries
- Splits at natural semantic boundaries: paragraphs, sections, headers, lists
- `chunkSize` and `chunkOverlap` are NOT stored in database (not applicable)
- Better for: Narrative text, complex documents where context matters
- Chunks are self-contained complete thoughts
- Best for: Manuals, articles, documentation with clear structure
- Falls back to fixed-size chunking for texts under 500 characters

### Selection Guidelines
| Use Case | Recommended Strategy |
|----------|---------------------|
| Technical specifications | Fixed Size |
| API documentation | Fixed Size |
| User manuals | Semantic |
| Legal documents | Semantic |
| Scientific papers | Semantic |
| Code tutorials | Fixed Size |
| Procedural guides | Semantic |

## File Structure
```
ai-rag-consultant/
├── src/
│   ├── app/                    # Next.js app router
│   │   ├── api/                # API routes
│   │   │   ├── upload/         # File upload endpoint
│   │   │   ├── chat/           # Chat endpoint
│   │   │   └── status/         # Processing status
│   │   ├── page.tsx            # Main SPA page
│   │   └── layout.tsx          # Root layout
│   ├── components/            # React components
│   ├── services/               # Business logic
│   ├── lib/                    # Utilities
│   └── types/                  # TypeScript types
├── prisma/                     # Database schema
├── qdrant/                     # Qdrant configuration
├── rules/                      # Development rules
├── context.md                  # This file
├── semantic_graph.xml          # Module relationships
└── dev_plan.xml                # Development plan
```