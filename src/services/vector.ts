/**
 * ANCHOR: service_vector
 * PURPOSE: Qdrant vector database operations - upsert chunks, search, delete
 * Dependencies: @qdrant/js-client-rest, types
 * CRITICAL:
 *   - Use single collection for all documents with documentId filter
 *   - Include payload with document metadata
 *   - DO: Use appropriate vector dimensions (1536 for text-embedding-ada-002)
 *   - DONT: Search across all collections without filtering
 */

import { QdrantClient } from '@qdrant/js-client-rest';
import { getVectorSize } from './embedding';

const LOG_PREFIX = '[VECTOR]';
const COLLECTION_NAME = 'document_chunks';

export interface VectorChunk {
  id: string;
  documentId: string;
  content: string;
  pageNumber?: number;
  score?: number;
  metadata: Record<string, unknown>;
}

let client: QdrantClient | null = null;

function getClient(): QdrantClient {
  if (!client) {
    const url = process.env.QDRANT_URL;
    if (!url) {
      throw new Error(`${LOG_PREFIX} Missing QDRANT_URL environment variable`);
    }

    client = new QdrantClient({
      url: url,
      apiKey: process.env.QDRANT_API_KEY || undefined,
    });

    console.log(`${LOG_PREFIX} Qdrant client initialized, URL: ${url}`);
  }
  return client;
}

export async function ensureCollection(): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Ensuring collection exists: ${COLLECTION_NAME}`);

  try {
    const qdrant = getClient();
    const collections = await qdrant.getCollections();
    const exists = collections.collections.some((c) => c.name === COLLECTION_NAME);

    if (!exists) {
      console.log(`${LOG_PREFIX} Collection does not exist, creating...`);
      await qdrant.createCollection(COLLECTION_NAME, {
        vectors: {
          size: getVectorSize(),
          distance: 'Cosine',
        },
      });
      console.log(`${LOG_PREFIX} Collection created successfully`);
    } else {
      console.log(`${LOG_PREFIX} Collection already exists`);

      const info = await qdrant.getCollection(COLLECTION_NAME);
      const vectorsConfig = info.config.params?.vectors;
      const existingSize = typeof vectorsConfig === 'object' && vectorsConfig !== null
        ? (vectorsConfig as { size?: number }).size
        : undefined;

      if (existingSize && existingSize !== getVectorSize()) {
        console.warn(`${LOG_PREFIX} Vector size mismatch: collection has ${existingSize}, expected ${getVectorSize()}. Recreating collection...`);
        await qdrant.deleteCollection(COLLECTION_NAME);
        await qdrant.createCollection(COLLECTION_NAME, {
          vectors: {
            size: getVectorSize(),
            distance: 'Cosine',
          },
        });
        console.log(`${LOG_PREFIX} Collection recreated with correct vector size`);
      }
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Collection check completed in ${duration}ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to ensure collection:`, error);
    throw error;
  }
}

export async function indexChunks(
  documentId: string,
  chunks: VectorChunk[]
): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Indexing ${chunks.length} chunks for document: ${documentId}`);

  if (chunks.length === 0) {
    console.warn(`${LOG_PREFIX} No chunks to index`);
    return;
  }

  try {
    const qdrant = getClient();
    await ensureCollection();

    const expectedSize = getVectorSize();
    for (const chunk of chunks) {
      const vector = chunk.metadata.vector as number[];
      if (!vector || vector.length !== expectedSize) {
        throw new Error(`${LOG_PREFIX} Vector dimension mismatch: expected ${expectedSize}, got ${vector?.length || 'undefined'}`);
      }
    }

    const points = chunks.map((chunk, index) => ({
      id: chunk.id,
      vector: chunk.metadata.vector as number[],
      payload: {
        documentId: chunk.documentId,
        content: chunk.content,
        pageNumber: chunk.pageNumber,
        startIndex: chunk.metadata.startIndex,
        endIndex: chunk.metadata.endIndex,
      },
    }));

    console.log(`${LOG_PREFIX} Upserting ${points.length} points to Qdrant`);

    await qdrant.upsert(COLLECTION_NAME, {
      wait: true,
      points: points,
    });

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Successfully indexed ${points.length} chunks in ${duration}ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to index chunks:`, error);
    throw error;
  }
}

export async function searchChunks(
  queryVector: number[],
  documentId: string,
  limit: number = 5
): Promise<VectorChunk[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Searching chunks for document: ${documentId}, limit: ${limit}`);

  try {
    const qdrant = getClient();
    await ensureCollection();

    const searchResult = await qdrant.search(COLLECTION_NAME, {
      vector: queryVector,
      limit: limit,
      filter: {
        must: [
          {
            key: 'documentId',
            match: {
              value: documentId,
            },
          },
        ],
      },
      with_payload: true,
    });

    const chunks: VectorChunk[] = searchResult
      .filter((result) => result.payload !== null && result.payload !== undefined)
      .map((result) => ({
        id: String(result.id),
        documentId: (result.payload as Record<string, unknown>).documentId as string,
        content: (result.payload as Record<string, unknown>).content as string,
        pageNumber: (result.payload as Record<string, unknown>).pageNumber as number | undefined,
        score: result.score,
        metadata: {
          startIndex: (result.payload as Record<string, unknown>).startIndex as number,
          endIndex: (result.payload as Record<string, unknown>).endIndex as number,
        },
      }));

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Search completed in ${duration}ms, found ${chunks.length} chunks`);

    return chunks;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to search chunks:`, error);
    throw error;
  }
}

export async function deleteChunks(documentId: string): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Deleting chunks for document: ${documentId}`);

  try {
    const qdrant = getClient();

    await qdrant.delete(COLLECTION_NAME, {
      wait: true,
      filter: {
        must: [
          {
            key: 'documentId',
            match: {
              value: documentId,
            },
          },
        ],
      },
    });

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Successfully deleted chunks in ${duration}ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to delete chunks:`, error);
    throw error;
  }
}

export async function collectionInfo(): Promise<{ points: number; vectorsSize: number }> {
  try {
    const qdrant = getClient();
    const info = await qdrant.getCollection(COLLECTION_NAME);
    const vectorsConfig = info.config.params?.vectors;
    const size = typeof vectorsConfig === 'object' && vectorsConfig !== null
      ? (vectorsConfig as { size?: number }).size || 0
      : 0;
    return {
      points: info.points_count || 0,
      vectorsSize: size,
    };
  } catch {
    return { points: 0, vectorsSize: 0 };
  }
}

export async function getAllChunks(documentId: string): Promise<VectorChunk[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Getting all chunks for document: ${documentId}`);

  try {
    const qdrant = getClient();
    await ensureCollection();

    const scrollResult = await qdrant.scroll(COLLECTION_NAME, {
      filter: {
        must: [
          {
            key: 'documentId',
            match: {
              value: documentId,
            },
          },
        ],
      },
      with_payload: true,
      limit: 1000,
    });

    const chunks: VectorChunk[] = scrollResult.points
      .filter((result) => result.payload !== null && result.payload !== undefined)
      .map((result) => ({
        id: String(result.id),
        documentId: (result.payload as Record<string, unknown>).documentId as string,
        content: (result.payload as Record<string, unknown>).content as string,
        pageNumber: (result.payload as Record<string, unknown>).pageNumber as number | undefined,
        metadata: {
          startIndex: (result.payload as Record<string, unknown>).startIndex as number,
          endIndex: (result.payload as Record<string, unknown>).endIndex as number,
        },
      }));

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Retrieved ${chunks.length} chunks in ${duration}ms`);

    return chunks;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to get chunks:`, error);
    throw error;
  }
}
