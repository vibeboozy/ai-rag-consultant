/**
 * ANCHOR: api_documents
 * PURPOSE: CRUD operations for documents - list, get, delete documents
 * Dependencies: prisma, types
 * CRITICAL:
 *   - Delete must remove from Qdrant and file storage
 *   - List must include processing status
 *   - DO: Use Prisma transactions for delete operations
 *   - DONT: Allow deletion of documents currently processing
 */

import { NextRequest, NextResponse } from 'next/server';
import { listDocuments, deleteDocument, getDocument } from '@/services/document';

const LOG_PREFIX = '[API:Documents]';

export async function GET() {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Fetching all documents`);

  try {
    const documents = await listDocuments();

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Retrieved ${documents.length} documents in ${duration}ms`);

    return NextResponse.json({
      data: documents.map((doc) => ({
        id: doc.id,
        filename: doc.filename,
        status: doc.status,
        error: doc.error,
        pageCount: doc.pageCount,
        chunkingStrategy: doc.chunkingStrategy,
        chunkSize: doc.chunkSize,
        chunkOverlap: doc.chunkOverlap,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      })),
      error: null,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Fetch failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'FETCH_FAILED', message: 'Failed to fetch documents' },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received delete request`);

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'MISSING_ID', message: 'Document ID required' },
        },
        { status: 400 }
      );
    }

    console.log(`${LOG_PREFIX} Deleting document: ${id}`);

    const document = await getDocument(id);
    if (!document) {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'NOT_FOUND', message: 'Document not found' },
        },
        { status: 404 }
      );
    }

    if (document.status !== 'COMPLETED' && document.status !== 'FAILED') {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'INVALID_STATE', message: 'Cannot delete document while processing' },
        },
        { status: 400 }
      );
    }

    await deleteDocument(id);

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Document deleted in ${duration}ms`);

    return NextResponse.json({
      data: { id, deleted: true },
      error: null,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Delete failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'DELETE_FAILED', message: 'Failed to delete document' },
      },
      { status: 500 }
    );
  }
}