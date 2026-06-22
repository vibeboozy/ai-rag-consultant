/**
 * ANCHOR: types_api
 * PURPOSE: TypeScript types for API requests and responses
 * Dependencies: types
 */

export interface UploadRequest {
  filename: string;
  fileSize: number;
  mimeType: string;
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