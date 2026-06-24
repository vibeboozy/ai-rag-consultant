/**
 * ANCHOR: service_document
 * PURPOSE: Document lifecycle management - upload, parse, chunk, track status
 * Dependencies: prisma, parser, vector, embedding, types
 * CRITICAL:
 *   - All operations must update document status in DB
 *   - Parsing errors should mark document as failed
 *   - DO: Use transactions for status updates
 *   - DONT: Process documents without updating status
 */

import { prisma } from '@/lib/prisma';
import { parseDocument, chunkTextByPages } from './parser';
import { embedBatch } from './embedding';
import { indexChunks, deleteChunks as deleteVectorChunks } from './vector';
import fs from 'fs';
import path from 'path';
import type { ChunkingConfig, ChunkingStrategy } from '@/types/document';

const LOG_PREFIX = '[DOCUMENT]';

export type DocumentStatus =
  | 'PENDING'
  | 'PARSING'
  | 'CHUNKING'
  | 'EMBEDDING'
  | 'INDEXING'
  | 'COMPLETED'
  | 'FAILED';

export interface Document {
  id: string;
  filename: string;
  filePath: string;
  status: DocumentStatus;
  error?: string;
  pageCount?: number;
  chunkingStrategy: ChunkingStrategy;
  chunkSize?: number;
  chunkOverlap?: number;
  createdAt: Date;
  updatedAt: Date;
}

async function updateDocumentStatus(
  documentId: string,
  status: DocumentStatus,
  error?: string
): Promise<void> {
  console.log(`${LOG_PREFIX} Updating document ${documentId} status to ${status}`);

  await prisma.document.update({
    where: { id: documentId },
    data: {
      status,
      error: error || null,
      ...(status === 'PARSING' && { pageCount: undefined }),
    },
  });
}

export async function createDocument(
  filename: string,
  filePath: string,
  fileSize: number,
  mimeType: string = 'application/pdf',
  chunkingStrategy: ChunkingStrategy = 'FIXED_SIZE',
  chunkSize?: number,
  chunkOverlap?: number
): Promise<Document> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Creating document: ${filename}, path: ${filePath}, chunkingStrategy: ${chunkingStrategy}`);

  try {
    const documentData: {
      filename: string;
      filePath: string;
      fileSize: number;
      mimeType: string;
      status: 'PENDING';
      chunkingStrategy: ChunkingStrategy;
      chunkSize?: number;
      chunkOverlap?: number;
    } = {
      filename,
      filePath,
      fileSize,
      mimeType,
      status: 'PENDING',
      chunkingStrategy,
    };

    if (chunkingStrategy === 'FIXED_SIZE' && chunkSize !== undefined && chunkOverlap !== undefined) {
      documentData.chunkSize = chunkSize;
      documentData.chunkOverlap = chunkOverlap;
    }

    const document = await prisma.document.create({
      data: documentData,
    }) as {
      id: string;
      filename: string;
      filePath: string;
      status: string;
      pageCount: number | null;
      chunkingStrategy: string;
      chunkSize: number | null;
      chunkOverlap: number | null;
      createdAt: Date;
      updatedAt: Date;
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Document created in ${duration}ms, ID: ${document.id}`);

    return {
      id: document.id,
      filename: document.filename,
      filePath: document.filePath,
      status: document.status as DocumentStatus,
      pageCount: document.pageCount || undefined,
      chunkingStrategy: document.chunkingStrategy as ChunkingStrategy,
      chunkSize: document.chunkSize ?? undefined,
      chunkOverlap: document.chunkOverlap ?? undefined,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to create document:`, error);
    throw error;
  }
}

export async function processDocument(documentId: string): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting document processing: ${documentId}`);

  try {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
    }) as {
      id: string;
      filename: string;
      filePath: string;
      mimeType: string;
      status: string;
      chunkingStrategy: string;
      chunkSize: number | null;
      chunkOverlap: number | null;
    } | null;

    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    console.log(`${LOG_PREFIX} Document found: ${document.filename}, path: ${document.filePath}`);

    const chunkingStrategy = document.chunkingStrategy as ChunkingStrategy;
    const chunkConfig: ChunkingConfig = {
      strategy: chunkingStrategy,
      chunkSize: chunkingStrategy === 'FIXED_SIZE' ? (document.chunkSize ?? 1000) : 1000,
      chunkOverlap: chunkingStrategy === 'FIXED_SIZE' ? (document.chunkOverlap ?? 100) : 100,
    };

    console.log(`${LOG_PREFIX} Using chunking strategy: ${chunkingStrategy}, config:`, chunkConfig);

    await updateDocumentStatus(documentId, 'PARSING');
    console.log(`${LOG_PREFIX} Status updated to PARSING`);

    if (!fs.existsSync(document.filePath)) {
      throw new Error(`File not found at path: ${document.filePath}`);
    }

    const fileBuffer = fs.readFileSync(document.filePath);
    console.log(`${LOG_PREFIX} File read, size: ${fileBuffer.length} bytes, mimeType: ${document.mimeType}`);

    const parsed = await parseDocument(document.filePath, document.mimeType);
    console.log(`${LOG_PREFIX} Document parsed, pages: ${parsed.pageCount}`);

    await prisma.document.update({
      where: { id: documentId },
      data: { pageCount: parsed.pageCount },
    });

    await updateDocumentStatus(documentId, 'CHUNKING');
    console.log(`${LOG_PREFIX} Status updated to CHUNKING`);

    const chunks = await chunkTextByPages(parsed.pages, chunkConfig);
    console.log(`${LOG_PREFIX} Text chunked, chunks: ${chunks.length}`);

    await updateDocumentStatus(documentId, 'EMBEDDING');
    console.log(`${LOG_PREFIX} Status updated to EMBEDDING`);

    const chunkContents = chunks.map((c) => c.content);
    const embeddings = await embedBatch(chunkContents);
    console.log(`${LOG_PREFIX} Embeddings generated, count: ${embeddings.length}`);

    await updateDocumentStatus(documentId, 'INDEXING');
    console.log(`${LOG_PREFIX} Status updated to INDEXING`);

    const vectorChunks = chunks.map((chunk, index) => ({
      id: chunk.id,
      documentId: documentId,
      content: chunk.content,
      pageNumber: chunk.pageNumber,
      metadata: {
        vector: embeddings[index],
        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,
      },
    }));

    await indexChunks(documentId, vectorChunks);
    console.log(`${LOG_PREFIX} Chunks indexed in Qdrant`);

    await prisma.chunk.createMany({
      data: chunks.map((chunk) => ({
        id: chunk.id,
        documentId: documentId,
        content: chunk.content,
        pageNumber: chunk.pageNumber,
        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,
      })),
    });
    console.log(`${LOG_PREFIX} Chunks saved to PostgreSQL`);

    await updateDocumentStatus(documentId, 'COMPLETED');
    console.log(`${LOG_PREFIX} Status updated to COMPLETED`);

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Document processing completed in ${duration}ms`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`${LOG_PREFIX} Document processing failed: ${errorMessage}`);

    try {
      await updateDocumentStatus(documentId, 'FAILED', errorMessage);
    } catch (updateError) {
      console.error(`${LOG_PREFIX} Failed to update status to FAILED:`, updateError);
    }

    throw error;
  }
}

export async function deleteDocument(documentId: string): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Deleting document: ${documentId}`);

  try {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
    });

    if (!document) {
      console.warn(`${LOG_PREFIX} Document not found: ${documentId}`);
      return;
    }

    console.log(`${LOG_PREFIX} Deleting from Qdrant...`);
    await deleteVectorChunks(documentId);

    console.log(`${LOG_PREFIX} Deleting file from storage: ${document.filePath}`);
    const fileDir = path.dirname(document.filePath);
    if (fs.existsSync(fileDir)) {
      fs.rmSync(fileDir, { recursive: true, force: true });
    }

    console.log(`${LOG_PREFIX} Deleting from PostgreSQL...`);
    await prisma.document.delete({
      where: { id: documentId },
    });

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Document deleted in ${duration}ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to delete document:`, error);
    throw error;
  }
}

export async function getDocument(documentId: string): Promise<Document | null> {
  console.log(`${LOG_PREFIX} Fetching document: ${documentId}`);

  try {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
    }) as {
      id: string;
      filename: string;
      filePath: string;
      status: string;
      error: string | null;
      pageCount: number | null;
      chunkingStrategy: string;
      chunkSize: number | null;
      chunkOverlap: number | null;
      createdAt: Date;
      updatedAt: Date;
    } | null;

    if (!document) {
      console.log(`${LOG_PREFIX} Document not found: ${documentId}`);
      return null;
    }

    return {
      id: document.id,
      filename: document.filename,
      filePath: document.filePath,
      status: document.status as DocumentStatus,
      error: document.error || undefined,
      pageCount: document.pageCount || undefined,
      chunkingStrategy: document.chunkingStrategy as ChunkingStrategy,
      chunkSize: document.chunkSize ?? undefined,
      chunkOverlap: document.chunkOverlap ?? undefined,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to fetch document:`, error);
    throw error;
  }
}

export async function listDocuments(): Promise<Document[]> {
  console.log(`${LOG_PREFIX} Listing all documents`);

  try {
    const documents = await prisma.document.findMany({
      orderBy: { createdAt: 'desc' },
    });

    console.log(`${LOG_PREFIX} Found ${documents.length} documents`);

    return documents.map((doc) => {
      const d = doc as {
        id: string;
        filename: string;
        filePath: string;
        status: string;
        error: string | null;
        pageCount: number | null;
        chunkingStrategy: string;
        chunkSize: number | null;
        chunkOverlap: number | null;
        createdAt: Date;
        updatedAt: Date;
      };
      return {
        id: d.id,
        filename: d.filename,
        filePath: d.filePath,
        status: d.status as DocumentStatus,
        error: d.error || undefined,
        pageCount: d.pageCount || undefined,
        chunkingStrategy: d.chunkingStrategy as ChunkingStrategy,
        chunkSize: d.chunkSize ?? undefined,
        chunkOverlap: d.chunkOverlap ?? undefined,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
      };
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to list documents:`, error);
    throw error;
  }
}