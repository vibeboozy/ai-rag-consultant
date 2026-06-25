import { describe, it, expect, beforeAll } from 'vitest';
import { QdrantClient } from '@qdrant/js-client-rest';
import OpenAI from 'openai';
import { PrismaClient } from '@prisma/client';

const QDRANT_URL = process.env.QDRANT_URL || 'http://localhost:6333';
const DATABASE_URL = process.env.DATABASE_URL || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || '';

describe('Connection Tests', () => {
  describe('Qdrant', () => {
    it('should connect to Qdrant and retrieve collections', async () => {
      const client = new QdrantClient({
        url: QDRANT_URL,
        apiKey: process.env.QDRANT_API_KEY || undefined,
      });

      const collections = await client.getCollections();

      expect(collections).toBeDefined();
      expect(collections.collections).toBeInstanceOf(Array);
    });

    it('should list available collections', async () => {
      const client = new QdrantClient({
        url: QDRANT_URL,
        apiKey: process.env.QDRANT_API_KEY || undefined,
      });

      const collections = await client.getCollections();
      const collectionNames = collections.collections.map((c) => c.name);

      expect(collectionNames).toBeInstanceOf(Array);
      console.log(`Qdrant collections: ${collectionNames.join(', ')}`);
    });

    it('should create document_chunks collection if not exists', async () => {
      const client = new QdrantClient({
        url: QDRANT_URL,
        apiKey: process.env.QDRANT_API_KEY || undefined,
      });

      const COLLECTION_NAME = 'document_chunks';
      const collections = await client.getCollections();
      const exists = collections.collections.some((c) => c.name === COLLECTION_NAME);

      if (!exists) {
        await client.createCollection(COLLECTION_NAME, {
          vectors: {
            size: 2048,
            distance: 'Cosine',
          },
        });
      }

      const info = await client.getCollection(COLLECTION_NAME);
      expect(info).toBeDefined();
      expect(info.config).toBeDefined();
    });
  });

  describe('OpenRouter (OpenAI Compatible API)', () => {
    it('should have valid API key configured', () => {
      expect(OPENAI_API_KEY).toBeTruthy();
      expect(OPENAI_API_KEY.length).toBeGreaterThan(0);
    });

    it('should create OpenAI client with OpenRouter base URL', () => {
      const client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: OPENAI_API_KEY,
      });

      expect(client).toBeDefined();
    });

    it('should list available models', async () => {
      const client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: OPENAI_API_KEY,
      });

      const models = await client.models.list();

      expect(models).toBeDefined();
      expect(models.data).toBeInstanceOf(Array);
    });

    it('should generate embeddings with float encoding_format', async () => {
      const client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: OPENAI_API_KEY,
      });

      const response = await client.embeddings.create({
        model: 'llama-nemotron-embed-vl-1b-v2:free',
        input: 'Hello, this is a test embedding.',
        encoding_format: 'float',
      });

      expect(response).toBeDefined();
      expect(response.data).toBeInstanceOf(Array);
      expect(response.data.length).toBeGreaterThan(0);
      expect(response.data[0].embedding).toBeInstanceOf(Array);
      expect(response.data[0].embedding.length).toBe(2048);
      expect(typeof response.data[0].embedding[0]).toBe('number');
    });

    it('should generate batch embeddings with float encoding_format', async () => {
      const client = new OpenAI({
        baseURL: 'https://openrouter.ai/api/v1',
        apiKey: OPENAI_API_KEY,
      });

      const response = await client.embeddings.create({
        model: 'llama-nemotron-embed-vl-1b-v2:free',
        input: [
          'First test text for embedding.',
          'Second test text for embedding.',
          'Third test text for embedding.',
        ],
        encoding_format: 'float',
      });

      expect(response).toBeDefined();
      expect(response.data).toBeInstanceOf(Array);
      expect(response.data.length).toBe(3);
      response.data.forEach((item) => {
        expect(item.embedding).toBeInstanceOf(Array);
        expect(item.embedding.length).toBe(2048);
        expect(typeof item.embedding[0]).toBe('number');
      });
    });
  });

  describe('PostgreSQL Database', () => {
    it('should have DATABASE_URL configured', () => {
      expect(DATABASE_URL).toBeTruthy();
      expect(DATABASE_URL.length).toBeGreaterThan(0);
    });

    it('should connect to database and query documents table', async () => {
      const prisma = new PrismaClient({
        log: ['error'],
      });

      try {
        await prisma.$connect();

        const result = await prisma.$queryRaw<Array<{ tablename: string }>>`
          SELECT tablename FROM pg_tables WHERE schemaname = 'public'
        `;

        expect(result).toBeInstanceOf(Array);

        const tableNames = result.map((r) => r.tablename);
        expect(tableNames).toContain('documents');
      } finally {
        await prisma.$disconnect();
      }
    });

    it('should have documents table with correct schema', async () => {
      const prisma = new PrismaClient({
        log: ['error'],
      });

      try {
        await prisma.$connect();

        const columns = await prisma.$queryRaw<Array<{ column_name: string; data_type: string }>>`
          SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'documents'
        `;

        expect(columns).toBeInstanceOf(Array);

        const columnNames = columns.map((c) => c.column_name);
        expect(columnNames).toContain('id');
        expect(columnNames).toContain('filename');
        expect(columnNames).toContain('status');
        expect(columnNames).toContain('createdAt');
        expect(columnNames).toContain('updatedAt');
      } finally {
        await prisma.$disconnect();
      }
    });

    it('should have chunks table with correct schema', async () => {
      const prisma = new PrismaClient({
        log: ['error'],
      });

      try {
        await prisma.$connect();

        const columns = await prisma.$queryRaw<Array<{ column_name: string; data_type: string }>>`
          SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'chunks'
        `;

        expect(columns).toBeInstanceOf(Array);

        const columnNames = columns.map((c) => c.column_name);
        expect(columnNames).toContain('id');
        expect(columnNames).toContain('documentId');
        expect(columnNames).toContain('content');
      } finally {
        await prisma.$disconnect();
      }
    });

    it('should create and query a document record', async () => {
      const prisma = new PrismaClient({
        log: ['error'],
      });

      try {
        await prisma.$connect();

        const testFilename = `test-doc-${Date.now()}.pdf`;

        const doc = await prisma.document.create({
          data: {
            filename: testFilename,
            filePath: `/tmp/${testFilename}`,
            status: 'PENDING',
            mimeType: 'application/pdf',
          },
        });

        expect(doc.id).toBeTruthy();
        expect(doc.filename).toBe(testFilename);
        expect(doc.status).toBe('PENDING');

        await prisma.document.delete({ where: { id: doc.id } });
      } finally {
        await prisma.$disconnect();
      }
    });
  });
});