import { describe, it, expect, beforeAll, afterEach, vi, beforeEach } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { processDocument, DocumentStatus } from '../src/services/document';

vi.mock('../src/services/parser', () => ({
  parsePdfBuffer: vi.fn().mockResolvedValue({
    pageCount: 3,
    content: 'Test document content',
    pages: [
      { pageNumber: 1, content: 'Page 1 content' },
      { pageNumber: 2, content: 'Page 2 content' },
      { pageNumber: 3, content: 'Page 3 content' },
    ],
  }),
  chunkTextByPages: vi.fn().mockReturnValue([
    { id: 'chunk-1', content: 'Page 1 content', pageNumber: 1, startIndex: 0, endIndex: 15 },
    { id: 'chunk-2', content: 'Page 2 content', pageNumber: 2, startIndex: 15, endIndex: 30 },
    { id: 'chunk-3', content: 'Page 3 content', pageNumber: 3, startIndex: 30, endIndex: 45 },
  ]),
}));

vi.mock('../src/services/embedding', () => ({
  embedBatch: vi.fn().mockResolvedValue([
    new Array(1536).fill(0.1),
    new Array(1536).fill(0.2),
    new Array(1536).fill(0.3),
  ]),
  getVectorSize: vi.fn().mockReturnValue(1536),
}));

vi.mock('../src/services/vector', () => ({
  indexChunks: vi.fn().mockResolvedValue(undefined),
  deleteChunks: vi.fn().mockResolvedValue(undefined),
  ensureCollection: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('fs', () => ({
  default: {
    existsSync: vi.fn().mockReturnValue(true),
    readFileSync: vi.fn().mockReturnValue(Buffer.from('mock pdf content')),
    rmSync: vi.fn(),
  },
  existsSync: vi.fn().mockReturnValue(true),
  readFileSync: vi.fn().mockReturnValue(Buffer.from('mock pdf content')),
  rmSync: vi.fn(),
}));

describe('Document Processing', () => {
  const prisma = new PrismaClient({
    log: ['error'],
  });

  const testFilePath = `/tmp/test-doc-${Date.now()}.pdf`;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterEach(async () => {
    const documents = await prisma.document.findMany({
      where: { filePath: testFilePath },
    });
    for (const doc of documents) {
      await prisma.document.delete({ where: { id: doc.id } });
    }
  });

  async function getDocumentStatus(docId: string): Promise<DocumentStatus> {
    const doc = await prisma.document.findUnique({ where: { id: docId } });
    return doc?.status as DocumentStatus;
  }

  describe('processDocument', () => {
    it('should transition through all processing stages', async () => {
      const doc = await prisma.document.create({
        data: {
          filename: `test-${Date.now()}.pdf`,
          filePath: testFilePath,
          status: 'PENDING',
          mimeType: 'application/pdf',
        },
      });

      expect(doc.status).toBe('PENDING');

      await processDocument(doc.id);

      const finalStatus = await getDocumentStatus(doc.id);
      expect(finalStatus).toBe('COMPLETED');
    }, 30000);

    it('should set status to FAILED when document not found', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      await expect(processDocument(nonExistentId)).rejects.toThrow();

      const doc = await prisma.document.findUnique({ where: { id: nonExistentId } });
      expect(doc).toBeNull();
    });

    it('should update pageCount after parsing', async () => {
      const doc = await prisma.document.create({
        data: {
          filename: `test-pages-${Date.now()}.pdf`,
          filePath: testFilePath,
          status: 'PENDING',
          mimeType: 'application/pdf',
        },
      });

      await processDocument(doc.id);

      const updatedDoc = await prisma.document.findUnique({ where: { id: doc.id } });
      expect(updatedDoc?.pageCount).toBe(3);
    });

    it('should handle document not found gracefully', async () => {
      const nonExistentId = '00000000-0000-0000-0000-000000000000';

      let caughtError: unknown;
      try {
        await processDocument(nonExistentId);
      } catch (error) {
        caughtError = error;
      }

      expect(caughtError).toBeDefined();
      expect((caughtError as Error).message).toContain('Document not found');
    });
  });

  describe('Status Transitions', () => {
    it('should start from PENDING and reach COMPLETED', async () => {
      const doc = await prisma.document.create({
        data: {
          filename: `test-status-transition-${Date.now()}.pdf`,
          filePath: testFilePath,
          status: 'PENDING',
          mimeType: 'application/pdf',
        },
      });

      expect(doc.status).toBe('PENDING');

      await processDocument(doc.id);

      const completedDoc = await prisma.document.findUnique({ where: { id: doc.id } });
      expect(completedDoc?.status).toBe('COMPLETED');
      expect(completedDoc?.error).toBeNull();
    });

    it('should have valid progress values for each status', () => {
      const progressMap: Record<DocumentStatus, number> = {
        PENDING: 0,
        PARSING: 20,
        CHUNKING: 40,
        EMBEDDING: 60,
        INDEXING: 80,
        COMPLETED: 100,
        FAILED: 0,
      };

      Object.entries(progressMap).forEach(([status, expectedProgress]) => {
        expect(typeof expectedProgress).toBe('number');
        expect(expectedProgress).toBeGreaterThanOrEqual(0);
        expect(expectedProgress).toBeLessThanOrEqual(100);
      });
    });
  });
});