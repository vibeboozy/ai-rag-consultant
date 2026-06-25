/**
 * ANCHOR: api_upload
 * PURPOSE: Handle document file uploads - save to storage, create DB record, trigger processing
 * Dependencies: next, prisma, storage, document, types
 * CRITICAL:
 *   - Validate file type (PDF, DOC, DOCX, TXT, MD)
 *   - Validate file size (max 50MB)
 *   - Return document ID for tracking
 *   - DO: Use streaming for large files
 *   - DO: Generate unique document IDs
 *   - DONT: Trust client-provided filenames
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { saveUploadedFile } from '@/services/storage';
import { createDocument, processDocument } from '@/services/document';
import type { ChunkingStrategy } from '@/types/document';

const LOG_PREFIX = '[API:Upload]';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const ALLOWED_CHUNKING_STRATEGIES: ChunkingStrategy[] = ['FIXED_SIZE', 'SEMANTIC'];

const uploadSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().default('application/pdf'),
  chunkingStrategy: z.enum(['FIXED_SIZE', 'SEMANTIC']).default('FIXED_SIZE'),
  chunkSize: z.number().min(100).max(10000).optional(),
  chunkOverlap: z.number().min(0).max(1000).optional(),
});

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received upload request`);

  try {
    const body = await request.json();
    const validated = uploadSchema.parse(body);

    const base64Data = body.data;
    if (!base64Data || typeof base64Data !== 'string') {
      throw new Error('Missing file data');
    }

    const buffer = Buffer.from(base64Data, 'base64');
    console.log(`${LOG_PREFIX} File data decoded, size: ${buffer.length} bytes`);

    if (buffer.length > 50 * 1024 * 1024) {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'FILE_TOO_LARGE', message: 'Файл превышает лимит в 50 МБ' },
        },
        { status: 413 }
      );
    }

    if (!ALLOWED_MIME_TYPES.includes(validated.mimeType)) {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'INVALID_TYPE', message: 'Разрешены только PDF, DOC, DOCX, TXT и MD файлы' },
        },
        { status: 400 }
      );
    }

    console.log(`${LOG_PREFIX} Saving file: ${validated.filename}`);
    const { filePath, documentId } = await saveUploadedFile(
      buffer,
      validated.filename,
      validated.mimeType
    );

    console.log(`${LOG_PREFIX} Creating document record: ${documentId}`);
    const document = await createDocument(
      validated.filename,
      filePath,
      buffer.length,
      validated.mimeType,
      validated.chunkingStrategy as ChunkingStrategy,
      validated.chunkSize,
      validated.chunkOverlap
    );

    setTimeout(async () => {
      console.log(`${LOG_PREFIX} Starting background processing for: ${document.id}`);
      try {
        await processDocument(document.id);
      } catch (error) {
        console.error(`${LOG_PREFIX} Background processing failed:`, error);
      }
    }, 100);

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Upload completed in ${duration}ms, documentId: ${document.id}`);

    return NextResponse.json({
      data: {
        documentId: document.id,
        filename: document.filename,
        filePath: document.filePath,
        status: document.status,
        fileSize: buffer.length,
      },
      error: null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error(`${LOG_PREFIX} Validation error:`, error.errors);
      return NextResponse.json(
        {
          data: null,
          error: { code: 'VALIDATION_ERROR', message: 'Неверные данные загрузки' },
        },
        { status: 400 }
      );
    }

    console.error(`${LOG_PREFIX} Upload failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'UPLOAD_FAILED', message: 'Не удалось обработать загрузку' },
      },
      { status: 500 }
    );
  }
}