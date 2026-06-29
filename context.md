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
9. [x] RAG evaluation using Ragas-like metrics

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

## RAG Evaluation

### Overview
The system includes a RAG evaluation feature using Ragas-like metrics to assess the quality of the RAG pipeline. This helps users understand how well their documents are being indexed and retrieved.

### Evaluation Metrics
| Metric | Weight | Description |
|--------|--------|-------------|
| Answer Correctness | 25% | How accurately does the generated answer match the ground truth? |
| Answer Similarity | 15% | How semantically similar is the generated answer to the ground truth? |
| Answer Relevancy | 20% | How relevant is the generated answer to the question? |
| Context Precision | 15% | How precise and relevant are the retrieved contexts? |
| Context Recall | 15% | How well do the retrieved contexts cover the information needed? |
| Faithfulness | 10% | How faithful is the generated answer to the retrieved contexts? |

### Score Grades
| Score Range | Grade | Color |
|-------------|-------|-------|
| 80-100% | Excellent | Green |
| 60-79% | Good | Blue |
| 40-59% | Fair | Yellow/Warning |
| 0-39% | Poor | Red |

### Evaluation Flow
1. User clicks "Eval" button or score tag on a completed document
2. Evaluation modal opens with configuration options (question count)
3. System generates test questions from document content using LLM
4. For each question:
   - RAG pipeline is executed (query → embed → search → LLM)
   - Generated answer is evaluated using LLM-as-judge
5. Results displayed with detailed metrics and per-question breakdown
6. Overall score and grade shown, stored in database
7. Score tag updates immediately on modal close

### Error Handling
- Failed documents display clickable "Error" tag with AlertTriangle icon
- Clicking opens error modal with document name and error details
- Separate modals ensure each document's evaluation/error data is isolated

### API Endpoints
- `POST /api/evaluate` - Start evaluation for a document
- `GET /api/evaluate?documentId=` - Get evaluation status and results

### Storage
- Evaluation results stored in `EvaluationResult` table (one per document)
- Results include: score, metrics, test questions with generated answers

## File Structure
```
ai-rag-consultant/
├── src/
│   ├── app/                    # Next.js app router
│   │   ├── api/                # API routes
│   │   │   ├── upload/         # File upload endpoint
│   │   │   ├── chat/           # Chat endpoint
│   │   │   ├── documents/      # Document CRUD
│   │   │   ├── status/         # Processing status
│   │   │   └── evaluate/       # RAG evaluation
│   │   ├── page.tsx            # Main SPA page
│   │   └── layout.tsx          # Root layout
│   ├── components/            # React components
│   │   ├── evaluation-modal.tsx
│   │   ├── chunks-modal.tsx    # Modal showing retrieved chunks with scores
│   │   └── ...
│   ├── services/               # Business logic
│   │   ├── ragas-eval.ts      # RAG evaluation service
│   │   └── ...
│   ├── stores/                # Zustand stores
│   └── types/                  # TypeScript types
├── prisma/                     # Database schema (with EvaluationResult model)
├── qdrant/                     # Qdrant configuration
├── rules/                      # Development rules
├── context.md                  # This file
├── semantic_graph.xml          # Module relationships
└── dev_plan.xml                # Development plan
```

## Chat API Streaming

### SSE Format
Chat responses use Server-Sent Events (SSE) for streaming. Each event has a JSON payload:

```
// Text chunk event
{ "type": "text", "content": "partial response text" }

// Chunks metadata event (sent after response completes)
{ "type": "chunks", "chunks": [{ id, content, pageNumber, score, ... }] }

// Done event
{ "type": "done" }

// Error event
{ "type": "error", "message": "error description" }
```

### Chunk Search Configuration
- `MAX_CHUNKS = 10` - Maximum number of chunks retrieved from Qdrant per query
- Chunks are sorted by cosine similarity score (descending)
- Each chunk includes: `id`, `content`, `pageNumber`, `score`, `metadata`

## Components

### ChunksModal
Displays retrieved chunks used for RAG response generation:
- **Props**: `isOpen`, `onClose`, `chunks`, `question`
- **Features**:
  - Shows user's question that triggered the search
  - Displays chunks sorted by similarity score (highest first)
  - Visual score indicator with color coding (green >80%, blue >60%, yellow >40%, red <40%)
  - Expandable chunks showing full content and document position
  - Average score calculation for all retrieved chunks
