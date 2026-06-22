/**
 * ANCHOR: api_status
 * PURPOSE: Get processing status for a document - parsing, chunking, embedding progress
 * Dependencies: prisma, types
 * CRITICAL:
 *   - Return granular status (parsing, chunking, embedding, indexing, completed, failed)
 *   - Include error details if failed
 *   - DO: Cache status briefly to reduce DB load
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDocument } from '@/services/document';

const LOG_PREFIX = '[API:Status]';

const statusProgressMap: Record<string, number> = {
  PENDING: 0,
  PARSING: 20,
  CHUNKING: 40,
  EMBEDDING: 60,
  INDEXING: 80,
  COMPLETED: 100,
  FAILED: 0,
};

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received status request`);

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

    console.log(`${LOG_PREFIX} Fetching status for document: ${id}`);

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

    const response = {
      id: document.id,
      filename: document.filename,
      status: document.status,
      progress: statusProgressMap[document.status] ?? 0,
      error: document.error || null,
      pageCount: document.pageCount || null,
      createdAt: document.createdAt.toISOString(),
      updatedAt: document.updatedAt.toISOString(),
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Status retrieved in ${duration}ms: ${document.status}`);

    return NextResponse.json({
      data: response,
      error: null,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Status check failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'STATUS_FAILED', message: 'Failed to get status' },
      },
      { status: 500 }
    );
  }
}