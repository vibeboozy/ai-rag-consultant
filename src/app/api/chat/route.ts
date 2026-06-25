/**
 * ANCHOR: api_chat
 * PURPOSE: Process chat messages - embed query, search Qdrant, stream LLM response
 * Dependencies: openai, qdrant, types
 * CRITICAL:
 *   - Must use streaming for LLM responses
 *   - Must include document context in prompt
 *   - Must validate document IDs exist
 *   - DO: Limit context window to top-k relevant chunks
 *   - DONT: Send full document content to LLM
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { embedText } from '@/services/embedding';
import { searchChunks } from '@/services/vector';
import { streamChat } from '@/services/llm';
import { getDocument } from '@/services/document';

const LOG_PREFIX = '[API:Chat]';

const chatSchema = z.object({
  message: z.string().min(1).max(10000),
  documentId: z.string().uuid().optional(),
});

const MAX_CONTEXT_CHARS = 50000;
const MAX_CHUNKS = 10;

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received chat request`);

  try {
    const body = await request.json();
    const validated = chatSchema.parse(body);

    console.log(`${LOG_PREFIX} Message: "${validated.message.substring(0, 100)}..."`);

    if (validated.documentId) {
      console.log(`${LOG_PREFIX} Document ID: ${validated.documentId}`);

      const document = await getDocument(validated.documentId);
      if (!document) {
        return NextResponse.json(
          {
            data: null,
            error: { code: 'DOCUMENT_NOT_FOUND', message: 'Документ не найден' },
          },
          { status: 404 }
        );
      }

      if (document.status !== 'COMPLETED') {
        return NextResponse.json(
          {
            data: null,
            error: { code: 'DOCUMENT_NOT_READY', message: 'Документ ещё не готов для чата' },
          },
          { status: 400 }
        );
      }
    }

    let documentContext = '';

    if (validated.documentId) {
      console.log(`${LOG_PREFIX} Generating query embedding`);
      const queryVector = await embedText(validated.message);

      console.log(`${LOG_PREFIX} Searching Qdrant for relevant chunks`);
      const chunks = await searchChunks(queryVector, validated.documentId, MAX_CHUNKS);
      console.log(`${LOG_PREFIX} Found ${chunks.length} relevant chunks`);

      if (chunks.length > 0) {
        documentContext = chunks
          .map((chunk) => {
            const pageInfo = chunk.pageNumber ? ` (page ${chunk.pageNumber})` : '';
            return `[${pageInfo}] ${chunk.content}`;
          })
          .join('\n\n');

        if (documentContext.length > MAX_CONTEXT_CHARS) {
          documentContext = documentContext.substring(0, MAX_CONTEXT_CHARS) + '\n\n[Context truncated...]';
        }
      }
    }

    console.log(`${LOG_PREFIX} Starting LLM stream`);

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder();

        try {
          let fullResponse = '';

          for await (const chunk of streamChat({
            messages: [{ role: 'user', content: validated.message }],
            documentContext,
          })) {
            fullResponse += chunk;
            controller.enqueue(encoder.encode(chunk));
          }

          console.log(`${LOG_PREFIX} Stream completed, total length: ${fullResponse.length}`);
          controller.close();
        } catch (error) {
          console.error(`${LOG_PREFIX} Stream error:`, error);
          controller.enqueue(encoder.encode(`Ошибка: Не удалось сгенерировать ответ`));
          controller.close();
        }
      },
    });

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Chat response started in ${duration}ms`);

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error(`${LOG_PREFIX} Validation error:`, error.errors);
      return NextResponse.json(
        {
          data: null,
          error: { code: 'VALIDATION_ERROR', message: 'Неверные данные чата' },
        },
        { status: 400 }
      );
    }

    console.error(`${LOG_PREFIX} Chat failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'CHAT_FAILED', message: 'Не удалось обработать сообщение' },
      },
      { status: 500 }
    );
  }
}