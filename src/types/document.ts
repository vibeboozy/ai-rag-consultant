/**
 * ANCHOR: types_document
 * PURPOSE: Core document types used across the application
 */

export interface Document {
  id: string;
  filename: string;
  filePath: string;
  status: DocumentStatus;
  error?: string;
  pageCount?: number;
  fileSize?: number;
  mimeType: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DocumentStatus =
  | 'PENDING'
  | 'PARSING'
  | 'CHUNKING'
  | 'EMBEDDING'
  | 'INDEXING'
  | 'COMPLETED'
  | 'FAILED';

export interface Chunk {
  id: string;
  documentId: string;
  content: string;
  pageNumber?: number;
  startIndex: number;
  endIndex: number;
  vector: number[];
  createdAt: Date;
}