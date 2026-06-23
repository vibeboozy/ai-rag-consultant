/**
 * ANCHOR: service_parser
 * PURPOSE: Document parsing - extract text from PDFs, DOCX, TXT, MD files, chunk content
 * Dependencies: pdf-parse, mammoth (for docx), types, llm
 * CRITICAL:
 *   - Handle OCR for scanned PDFs when possible
 *   - Preserve page numbers for reference
 *   - DO: Clean extracted text (remove excessive whitespace)
 *   - DONT: Lose important content during parsing
 */

import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import wordExtractor from 'word-extractor';
import { chat } from './llm';
import type { ChunkingConfig, ChunkingStrategy } from '@/types/document';

const execAsync = promisify(exec);

const LOG_PREFIX = '[PARSER]';

export interface ParsedDocument {
  content: string;
  pageCount: number;
  pages: { pageNumber: number; content: string }[];
}

export interface TextChunk {
  id: string;
  content: string;
  pageNumber?: number;
  startIndex: number;
  endIndex: number;
}

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 100;

function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/^\s+|\s+$/gm, '')
    .trim();
}

const ENCODINGS_TO_TRY = ['utf-8', 'windows-1251', 'cp1251', 'iso-8859-1', 'latin1'];

function readFileWithEncoding(filePath: string): string {
  const buffer = fs.readFileSync(filePath);

  if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    return buffer.toString('utf-8' as BufferEncoding).slice(1);
  }
  if (buffer.length >= 2) {
    if (buffer[0] === 0xFF && buffer[1] === 0xFE) return buffer.toString('utf-16le' as BufferEncoding);
    if (buffer[0] === 0xFE && buffer[1] === 0xFF) return buffer.toString('utf-16be' as BufferEncoding);
  }

  const hasUtf16Nulls = checkUtf16NullBytes(buffer);
  if (hasUtf16Nulls) {
    try {
      const le = buffer.toString('utf-16le' as BufferEncoding);
      const be = buffer.toString('utf-16be' as BufferEncoding);
      return getBetterUtf16(le, be);
    } catch {
    }
  }

  for (const encoding of ENCODINGS_TO_TRY) {
    try {
      const text = buffer.toString(encoding as BufferEncoding);
      if (isValidText(text, encoding)) {
        console.log(`${LOG_PREFIX} Successfully decoded with encoding: ${encoding}`);
        return text;
      }
    } catch {
      continue;
    }
  }

  return buffer.toString('utf-8');
}

function checkUtf16NullBytes(buffer: Buffer): boolean {
  let nullCount = 0;
  for (let i = 1; i < buffer.length; i += 2) {
    if (buffer[i] === 0x00) nullCount++;
  }
  return nullCount > buffer.length / 4;
}

function getBetterUtf16(le: string, be: string): string {
  const leScore = scoreText(le);
  const beScore = scoreText(be);
  return leScore >= beScore ? le : be;
}

function scoreText(text: string): number {
  if (!text || text.length < 10) return 0;

  const cyrillicCount = (text.match(/[\u0400-\u04FF]/g) || []).length;
  const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
  const wordLikeCount = (text.match(/[a-zA-Zа-яА-ЯёЁ]{3,}/g) || []).length;
  const controlChars = (text.match(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g) || []).length;

  return wordLikeCount * 10 + cyrillicCount + latinCount - controlChars * 2;
}

function isValidText(text: string, encoding: string): boolean {
  if (!text || text.length < 10) return false;

  const controlChars = (text.match(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g) || []).length;
  if (controlChars > text.length * 0.05) return false;

  const score = scoreText(text);
  if (score < 20) return false;

  const cyrillicRatio = (text.match(/[\u0400-\u04FF]/g) || []).length / text.length;
  const latinRatio = (text.match(/[a-zA-Z]/g) || []).length / text.length;

  if (cyrillicRatio > 0.2 || latinRatio > 0.3) return true;

  const words = text.match(/[a-zA-Zа-яА-ЯёЁ]{4,}/g) || [];
  return words.length >= 3;
}

export async function parseDocument(filePath: string, mimeType?: string): Promise<ParsedDocument> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to parse document at: ${filePath}`);

  try {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const fileBuffer = fs.readFileSync(filePath);
    console.log(`${LOG_PREFIX} Read file buffer, size: ${fileBuffer.length} bytes`);

    const ext = path.extname(filePath).toLowerCase();
    const type = mimeType || getMimeTypeFromExt(ext);

    let parsed: ParsedDocument;

    if (type === 'application/pdf') {
      parsed = await parsePdfBuffer(fileBuffer);
    } else if (type === 'text/plain' || type === 'text/markdown') {
      parsed = parseTextBuffer(fileBuffer, type);
    } else if (type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      parsed = await parseDocxBuffer(fileBuffer);
    } else if (type === 'application/msword') {
      parsed = await parseDocBuffer(fileBuffer);
    } else {
      throw new Error(`Unsupported file type: ${type}`);
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Document parsed successfully in ${duration}ms, ${parsed.pageCount} pages, ${parsed.content.length} chars`);

    return parsed;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to parse document:`, error);
    throw error;
  }
}

function getMimeTypeFromExt(ext: string): string {
  const mimeTypes: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

export async function parsePdfBuffer(buffer: Buffer): Promise<ParsedDocument> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to parse PDF buffer, size: ${buffer.length} bytes`);

  try {
    const data = await pdfParse(buffer) as { numpages?: number; text?: string; pages?: string[] };

    if (!data) {
      throw new Error('pdf-parse returned empty data');
    }

    const pageCount = data.numpages ?? 0;
    const text = data.text ?? '';

    let pages: { pageNumber: number; content: string }[] = [];

    if (data.pages && Array.isArray(data.pages)) {
      pages = data.pages.map((pageContent: string, index: number) => ({
        pageNumber: index + 1,
        content: cleanText(pageContent || ''),
      }));
    } else if (text) {
      const textPages = text.split('\n\n');
      pages = textPages.map((content, index) => ({
        pageNumber: index + 1,
        content: cleanText(content),
      }));
    }

    if (pages.length === 0 && pageCount > 0) {
      pages = [{ pageNumber: 1, content: cleanText(text) }];
    }

    const result: ParsedDocument = {
      content: cleanText(text),
      pageCount: pageCount || pages.length,
      pages,
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} PDF buffer parsed in ${duration}ms, ${result.pageCount} pages, ${result.content.length} chars`);

    return result;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to parse PDF buffer:`, error);
    throw error;
  }
}

export function parseTextBuffer(buffer: Buffer, mimeType: string): ParsedDocument {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to parse text buffer, mimeType: ${mimeType}`);

  try {
    const text = buffer.toString('utf-8');
    const cleanedText = cleanText(text);
    const pageCount = 1;
    const pages = [{ pageNumber: 1, content: cleanedText }];

    const result: ParsedDocument = {
      content: cleanedText,
      pageCount,
      pages,
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Text buffer parsed in ${duration}ms, ${result.content.length} chars`);

    return result;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to parse text buffer:`, error);
    throw error;
  }
}

export async function parseDocxBuffer(buffer: Buffer): Promise<ParsedDocument> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to parse DOCX buffer, size: ${buffer.length} bytes`);

  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value;
    const cleanedText = cleanText(text);
    const pageCount = 1;
    const pages = [{ pageNumber: 1, content: cleanedText }];

    const parsed: ParsedDocument = {
      content: cleanedText,
      pageCount,
      pages,
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} DOCX buffer parsed in ${duration}ms, ${parsed.content.length} chars`);

    return parsed;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to parse DOCX buffer:`, error);
    throw error;
  }
}

export async function parseDocBuffer(buffer: Buffer): Promise<ParsedDocument> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to parse DOC buffer, size: ${buffer.length} bytes`);

  const isZipFormat = buffer[0] === 0x50 && buffer[1] === 0x4B;
  if (isZipFormat) {
    console.log(`${LOG_PREFIX} File appears to be DOCX format, trying mammoth instead`);
    return parseDocxBuffer(buffer);
  }

  try {
    const extractor = new wordExtractor();
    const result = await extractor.extract(Buffer.from(buffer));
    const text = result.getBody();
    const cleanedText = cleanText(text || '');

    if (cleanedText && cleanedText.length > 0) {
      const parsed: ParsedDocument = {
        content: cleanedText,
        pageCount: 1,
        pages: [{ pageNumber: 1, content: cleanedText }],
      };

      const duration = Date.now() - startTime;
      console.log(`${LOG_PREFIX} DOC buffer parsed via word-extractor in ${duration}ms, ${parsed.content.length} chars`);

      return parsed;
    }
  } catch (error) {
    console.log(`${LOG_PREFIX} word-extractor failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  console.log(`${LOG_PREFIX} Trying LibreOffice soffice for DOC conversion...`);

  const tempDir = path.join(process.env.TEMP || process.env.TMP || '/tmp', `doc-parse-${Date.now()}`);
  const inputPath = path.join(tempDir, 'input.doc');
  const outputPath = path.join(tempDir, 'output.txt');

  try {
    fs.mkdirSync(tempDir, { recursive: true });
    fs.writeFileSync(inputPath, buffer);

    const sofficePaths = [
      'soffice',
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
    ];

    let sofficePath = '';
    for (const sp of sofficePaths) {
      try {
        if (fs.existsSync(sp)) {
          sofficePath = sp;
          break;
        }
        await execAsync(`${sp} --version`);
        sofficePath = sp;
        break;
      } catch {
        continue;
      }
    }

    if (!sofficePath) {
      throw new Error('LibreOffice soffice not found. Please install LibreOffice or convert .doc files to .docx format.');
    }

    const sofficeCommand = `"${sofficePath}" --headless --convert-to txt --outdir "${tempDir}" "${inputPath}"`;
    console.log(`${LOG_PREFIX} Running: ${sofficeCommand}`);

    await execAsync(sofficeCommand, { timeout: 60000 });

    if (!fs.existsSync(outputPath)) {
      const altOutput = path.join(tempDir, 'input.txt');
      if (fs.existsSync(altOutput)) {
        fs.copyFileSync(altOutput, outputPath);
      }
    }

    if (!fs.existsSync(outputPath)) {
      throw new Error('LibreOffice conversion failed - output file not found');
    }

    const text = readFileWithEncoding(outputPath);
    const cleanedText = cleanText(text);

    const parsed: ParsedDocument = {
      content: cleanedText,
      pageCount: 1,
      pages: [{ pageNumber: 1, content: cleanedText }],
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} DOC buffer parsed via LibreOffice in ${duration}ms, ${parsed.content.length} chars`);

    return parsed;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`${LOG_PREFIX} LibreOffice conversion failed: ${errorMessage}`);

    throw new Error(
      `Unable to parse .doc file. ${errorMessage}. ` +
      'Try converting the file to .docx format or install LibreOffice.'
    );
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

export function chunkText(
  text: string,
  pageNumber?: number,
  config?: ChunkingConfig
): TextChunk[] {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to chunk text, length: ${text.length}, pageNumber: ${pageNumber}, config:`, config);

  if (!text || !text.trim()) {
    console.warn(`${LOG_PREFIX} Empty text provided, returning empty chunks`);
    return [];
  }

  const chunkSize = config?.chunkSize ?? DEFAULT_CHUNK_SIZE;
  const chunkOverlap = config?.chunkOverlap ?? DEFAULT_CHUNK_OVERLAP;

  const chunks: TextChunk[] = [];
  let startIndex = 0;
  let chunkCount = 0;

  while (startIndex < text.length) {
    let endIndex = Math.min(startIndex + chunkSize, text.length);

    if (endIndex < text.length) {
      const lastPeriod = text.lastIndexOf('.', endIndex);
      const lastNewline = text.lastIndexOf('\n', endIndex);
      const lastSpace = text.lastIndexOf(' ', endIndex);

      const breakpoint = Math.max(lastPeriod, lastNewline, lastSpace);

      if (breakpoint > startIndex + chunkSize / 2) {
        endIndex = breakpoint + 1;
      }
    }

    const chunkContent = text.slice(startIndex, endIndex).trim();

    if (chunkContent.length > 0) {
      chunks.push({
        id: crypto.randomUUID(),
        content: chunkContent,
        pageNumber,
        startIndex,
        endIndex,
      });
      chunkCount++;
    }

    const overlapStart = endIndex - chunkOverlap;
    if (overlapStart <= startIndex) {
      break;
    }
    startIndex = overlapStart;
  }

  const duration = Date.now() - startTime;
  console.log(`${LOG_PREFIX} Text chunked in ${duration}ms, created ${chunkCount} chunks`);

  return chunks;
}

export async function chunkTextSemantic(
  text: string,
  pageNumber?: number,
  chunkSize: number = DEFAULT_CHUNK_SIZE
): Promise<TextChunk[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting semantic chunking, text length: ${text.length}, pageNumber: ${pageNumber}`);

  if (!text || !text.trim()) {
    console.warn(`${LOG_PREFIX} Empty text provided, returning empty chunks`);
    return [];
  }

  if (text.length < 500) {
    console.log(`${LOG_PREFIX} Text too short for semantic chunking, using fixed-size chunking`);
    return chunkText(text, pageNumber, { strategy: 'FIXED_SIZE', chunkSize, chunkOverlap: DEFAULT_CHUNK_OVERLAP });
  }

  try {
    const prompt = `Analyze the following text and identify logical semantic boundaries for chunking.
Your task is to divide the text into meaningful, self-contained chunks that represent complete thoughts or sections.
Return a JSON array where each element represents a chunk with:
- "start": character index where this chunk starts
- "end": character index where this chunk ends
- "content": the actual text content of the chunk

Rules:
1. Each chunk should be semantically coherent (a complete paragraph, section, or thought)
2. Prefer breaking at natural boundaries: paragraph breaks, section headers, numbered lists, bullet points
3. If no natural break is nearby, break at sentence boundaries (period + space)
4. Minimum chunk size: 200 characters (merge smaller chunks if possible)
5. Maximum chunk size: ${chunkSize * 2} characters
6. Return between 2-20 chunks depending on text length
7. Always include ALL text content - no truncation or summarization

Text to analyze:
${text.substring(0, 15000)}${text.length > 15000 ? '\n\n[Text truncated for analysis]' : ''}

Return ONLY the JSON array, no other text.`;

    const response = await chat({
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 4000,
    });

    let jsonStr = response.trim();
    const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    const boundaries = JSON.parse(jsonStr) as Array<{ start: number; end: number; content: string }>;

    const chunks: TextChunk[] = boundaries.map((boundary) => ({
      id: crypto.randomUUID(),
      content: boundary.content.trim(),
      pageNumber,
      startIndex: boundary.start,
      endIndex: boundary.end,
    }));

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Semantic chunking completed in ${duration}ms, created ${chunks.length} chunks`);

    return chunks;
  } catch (error) {
    console.error(`${LOG_PREFIX} Semantic chunking failed:`, error);
    console.log(`${LOG_PREFIX} Falling back to fixed-size chunking`);
    return chunkText(text, pageNumber, { strategy: 'FIXED_SIZE', chunkSize, chunkOverlap: DEFAULT_CHUNK_OVERLAP });
  }
}

export async function chunkTextByPages(
  pages: { pageNumber: number; content: string }[],
  config?: ChunkingConfig
): Promise<TextChunk[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting to chunk text by pages, ${pages.length} pages, config:`, config);

  const allChunks: TextChunk[] = [];

  for (const page of pages) {
    if (page.content.trim()) {
      if (config?.strategy === 'SEMANTIC') {
        const semanticChunks = await chunkTextSemantic(
          page.content,
          page.pageNumber,
          config.chunkSize ?? DEFAULT_CHUNK_SIZE
        );
        allChunks.push(...semanticChunks);
      } else {
        const pageChunks = chunkText(page.content, page.pageNumber, config);
        allChunks.push(...pageChunks);
      }
    }
  }

  const duration = Date.now() - startTime;
  console.log(`${LOG_PREFIX} Pages chunked in ${duration}ms, created ${allChunks.length} total chunks`);

  return allChunks;
}

export function getDefaultChunkConfig(): { size: number; overlap: number } {
  return {
    size: DEFAULT_CHUNK_SIZE,
    overlap: DEFAULT_CHUNK_OVERLAP,
  };
}
