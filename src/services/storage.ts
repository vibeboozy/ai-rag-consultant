/**
 * ANCHOR: service_storage
 * PURPOSE: File storage operations - save uploaded files, delete files
 * Dependencies: fs, path
 * CRITICAL:
 *   - Sanitize filenames to prevent path traversal
 *   - Create unique directories per document
 *   - DO: Validate file types before saving
 */

import fs from 'fs';
import path from 'path';

const LOG_PREFIX = '[STORAGE]';
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_FILE_SIZE = 50 * 1024 * 1024;

function sanitizeFilename(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function ensureUploadDir(): void {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    console.log(`${LOG_PREFIX} Created upload directory: ${UPLOAD_DIR}`);
  }
}

export async function saveUploadedFile(
  buffer: Buffer,
  filename: string,
  mimeType: string
): Promise<{ filePath: string; documentId: string }> {
  const startTime = Date.now();
  const documentId = crypto.randomUUID();
  const safeFilename = sanitizeFilename(filename);

  console.log(`${LOG_PREFIX} Saving file: ${filename} (${buffer.length} bytes)`);

  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new Error(`Invalid file type: ${mimeType}. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`);
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(`File too large: ${buffer.length} bytes. Max: ${MAX_FILE_SIZE} bytes`);
  }

  try {
    ensureUploadDir();

    const documentDir = path.join(UPLOAD_DIR, documentId);
    fs.mkdirSync(documentDir, { recursive: true });

    const filePath = path.join(documentDir, safeFilename);
    fs.writeFileSync(filePath, buffer);

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} File saved in ${duration}ms: ${filePath}`);

    return { filePath, documentId };
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to save file:`, error);
    throw error;
  }
}

export async function deleteFile(filePath: string): Promise<void> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Deleting file: ${filePath}`);

  try {
    const dir = path.dirname(filePath);

    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} File deleted in ${duration}ms`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to delete file:`, error);
    throw error;
  }
}

export function getUploadDir(): string {
  return UPLOAD_DIR;
}

export function getAllowedMimeTypes(): string[] {
  return [...ALLOWED_MIME_TYPES];
}

export function getMaxFileSize(): number {
  return MAX_FILE_SIZE;
}