/**
 * ANCHOR: store_document
 * PURPOSE: Zustand store for document state - list, upload progress, selected documents
 * Dependencies: zustand, types
 * CRITICAL:
 *   - Must sync with backend state
 *   - Handle optimistic updates for uploads
 */

import { create } from 'zustand';

export type DocumentStatus =
  | 'pending'
  | 'parsing'
  | 'chunking'
  | 'embedding'
  | 'indexing'
  | 'completed'
  | 'failed';

export interface Document {
  id: string;
  filename: string;
  status: DocumentStatus;
  progress: number;
  error?: string;
  pageCount?: number;
  createdAt: Date;
}

interface DocumentState {
  documents: Document[];
  selectedDocumentIds: string[];
  processingStatus: DocumentStatus | null;
  uploadProgress: number;

  addDocument: (document: Document) => void;
  updateDocument: (id: string, updates: Partial<Document>) => void;
  removeDocument: (id: string) => void;
  setSelectedDocuments: (ids: string[]) => void;
  toggleDocumentSelection: (id: string) => void;
  setProcessingStatus: (status: DocumentStatus | null) => void;
  setUploadProgress: (progress: number) => void;
  clearError: (id: string) => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  documents: [],
  selectedDocumentIds: [],
  processingStatus: null,
  uploadProgress: 0,

  addDocument: (document) =>
    set((state) => ({
      documents: [document, ...state.documents],
    })),

  updateDocument: (id, updates) =>
    set((state) => ({
      documents: state.documents.map((doc) =>
        doc.id === id ? { ...doc, ...updates } : doc
      ),
    })),

  removeDocument: (id) =>
    set((state) => ({
      documents: state.documents.filter((doc) => doc.id !== id),
      selectedDocumentIds: state.selectedDocumentIds.filter(
        (docId) => docId !== id
      ),
    })),

  setSelectedDocuments: (ids) =>
    set({ selectedDocumentIds: ids }),

  toggleDocumentSelection: (id) =>
    set((state) => ({
      selectedDocumentIds: state.selectedDocumentIds.includes(id)
        ? state.selectedDocumentIds.filter((docId) => docId !== id)
        : [...state.selectedDocumentIds, id],
    })),

  setProcessingStatus: (status) =>
    set({ processingStatus: status }),

  setUploadProgress: (progress) =>
    set({ uploadProgress: progress }),

  clearError: (id) =>
    set((state) => ({
      documents: state.documents.map((doc) =>
        doc.id === id ? { ...doc, error: undefined } : doc
      ),
    })),
}));