# AI RAG Consultant

## Purpose
RAG (Retrieval-Augmented Generation) system for conversational Q&A over uploaded PDF documents. Users upload manuals/documentation and chat with AI to get answers based on document content.

## Architecture

```
User Upload → Parse PDF → Chunk → Embed → Index in Qdrant
User Query  → Embed    → Search Qdrant → Retrieve chunks → LLM → Response
```

## Key Files

| Layer | Files | Purpose |
|-------|-------|---------|
| **API Routes** | `src/app/api/{upload,chat,documents,status}/route.ts` | REST endpoints |
| **Services** | `src/services/{document,vector,embedding,llm,parser}.ts` | Business logic |
| **Stores** | `src/stores/{document,chat}-store.ts` | Zustand state |
| **Components** | `src/components/{upload-zone,chat-interface,processing-status,chunks-modal}.tsx` | UI |
| **Data** | `prisma/schema.prisma` | PostgreSQL schema |

## Important Patterns

- **API Response Format**: `{ data: T, error: { code, message } | null }`
- **Document Status Flow**: `PENDING → PARSING → CHUNKING → EMBEDDING → INDEXING → COMPLETED`
- **All ANCHORs**: Each module tagged with `// ANCHOR: module_name` for semantic search
- **TypeScript Strict Mode**: Full type safety enabled
- **Streaming**: Chat responses streamed via SSE with chunk metadata

## Quick Start

```bash
npm install && npx prisma db push && npm run dev
```

## Full Setup
See `project_init.md` for environment variables, database setup, and Qdrant configuration.

## Development

```bash
npm run dev      # Development server
npm run build    # Production build
npm run lint     # Lint code
npm run typecheck # Type check
npx prisma studio # Database UI
```

## Rules
Read before making changes:
1. `context.md` — Tech stack, architecture, goals
2. `rules/anchor_standards.xml` — Non-negotiable rules
3. `rules/coding_standards.xml` — Code style and patterns
4. `requirements.md` — источник истины по продукту и MVP.
