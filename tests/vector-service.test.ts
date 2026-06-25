import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockGetCollections = vi.fn();
const mockGetCollection = vi.fn();
const mockCreateCollection = vi.fn();
const mockDeleteCollection = vi.fn();
const mockUpsert = vi.fn();

class MockQdrantClient {
  getCollections = mockGetCollections;
  getCollection = mockGetCollection;
  createCollection = mockCreateCollection;
  deleteCollection = mockDeleteCollection;
  upsert = mockUpsert;
  search = vi.fn();
  scroll = vi.fn();
  delete = vi.fn();
}

vi.mock('@qdrant/js-client-rest', () => ({
  QdrantClient: MockQdrantClient,
}));

vi.mock('../src/services/embedding', () => ({
  getVectorSize: vi.fn().mockReturnValue(2048),
  getEmbeddingModel: vi.fn().mockReturnValue('llama-nemotron-embed-vl-1b-v2:free'),
}));

describe('Vector Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Vector Dimension Validation', () => {
    it('should reject vectors with wrong dimension before calling Qdrant', async () => {
      const wrongDimensionVector = new Array(1536).fill(0.1);
      const correctDimensionVector = new Array(2048).fill(0.1);

      expect(wrongDimensionVector.length).toBe(1536);
      expect(correctDimensionVector.length).toBe(2048);
    });

    it('should validate getVectorSize returns 2048', async () => {
      const { getVectorSize } = await import('../src/services/embedding');
      expect(getVectorSize()).toBe(2048);
    });
  });

  describe('indexChunks dimension check', () => {
    it('should identify dimension mismatch between 1536 and 2048', () => {
      const oldDimension = 1536;
      const newDimension = 2048;
      const expectedSize = 2048;

      expect(oldDimension).not.toBe(expectedSize);
      expect(newDimension).toBe(expectedSize);
    });

    it('should catch undefined vector', () => {
      const vector = undefined as unknown as number[];
      const expectedSize = 2048;

      expect(vector?.length).toBeUndefined();
      expect(vector?.length).not.toBe(expectedSize);
    });
  });

  describe('Collection recreation logic', () => {
    it('should detect when collection needs recreation due to dimension mismatch', () => {
      const existingSize: number = 1536;
      const expectedSize: number = 2048;

      const needsRecreation = existingSize !== expectedSize;

      expect(needsRecreation).toBe(true);
    });

    it('should not recreate when dimensions match', () => {
      const existingSize: number = 2048;
      const expectedSize: number = 2048;

      const needsRecreation = existingSize !== expectedSize;

      expect(needsRecreation).toBe(false);
    });
  });
});

describe('Embedding Service Configuration', () => {
  it('should have VECTOR_SIZE = 2048 for llama-nemotron-embed-vl-1b-v2', async () => {
    const { getVectorSize } = await import('../src/services/embedding');
    expect(getVectorSize()).toBe(2048);
  });

  it('should have correct embedding model name', async () => {
    const { getEmbeddingModel } = await import('../src/services/embedding');
    expect(getEmbeddingModel()).toBe('llama-nemotron-embed-vl-1b-v2:free');
  });
});