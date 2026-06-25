/**
 * ANCHOR: types_api
 * PURPOSE: TypeScript types for API requests and responses
 * Dependencies: types
 */

import { ChunkingStrategy } from './document';

export interface UploadRequest {
  filename: string;
  fileSize: number;
  mimeType: string;
  chunkingStrategy?: ChunkingStrategy;
  chunkSize?: number;
  chunkOverlap?: number;
}

export interface UploadResponse {
  documentId: string;
  filePath: string;
  status: string;
}

export interface ChatRequest {
  message: string;
  documentIds?: string[];
  conversationId?: string;
}

export interface DocumentResponse {
  id: string;
  filename: string;
  status: string;
  pageCount?: number;
  createdAt: string;
}

export interface DocumentListItem {
  id: string;
  filename: string;
  status: string;
  error?: string;
  pageCount?: number;
  chunkingStrategy: string;
  chunkSize?: number;
  chunkOverlap?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StatusResponse {
  id: string;
  status: string;
  progress: number;
  error?: string;
}

export interface ApiError {
  code: string;
  message: string;
}

export interface ApiResponse<T> {
  data: T | null;
  error: ApiError | null;
}