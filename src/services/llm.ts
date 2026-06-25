/**
 * ANCHOR: service_llm
 * PURPOSE: LLM interaction with OpenRouter - chat completion, streaming
 * Dependencies: openai, types
 * CRITICAL:
 *   - Use google/gemini-2.5-flash-lite for cost efficiency
 *   - Include document context in system prompt
 *   - DO: Implement proper error handling and retries
 *   - DO: Stream responses for better UX
 *   - DONT: Exceed context window limits
 */

import OpenAI from 'openai';

const LOG_PREFIX = '[LLM]';
const MODEL = 'google/gemma-4-26b-a4b-it:free';
const MAX_TOKENS = 4096;
const MAX_CONTEXT_CHARS = 100000;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  messages: ChatMessage[];
  documentContext?: string;
  temperature?: number;
  maxTokens?: number;
}

let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error(`${LOG_PREFIX} Missing OPENAI_API_KEY or OPENROUTER_API_KEY environment variable`);
    }

    client = new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey: apiKey,
      defaultHeaders: {
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
        'X-Title': 'AI RAG Consultant',
      },
    });

    console.log(`${LOG_PREFIX} OpenAI client initialized for LLM`);
  }
  return client;
}

export function buildSystemPrompt(documentContext?: string): string {
  let prompt = `You are a helpful AI assistant answering questions about uploaded documents.

Your guidelines:
- Only answer questions based on the provided document context
- If the information is not in the context, say "I don't have enough information in the uploaded documents to answer this question."
- Be concise and direct in your answers
- Use the document context to provide accurate, specific answers
- Format your responses with clear structure when appropriate`;

  if (documentContext) {
    let truncatedContext = documentContext;
    if (documentContext.length > MAX_CONTEXT_CHARS) {
      truncatedContext = documentContext.substring(0, MAX_CONTEXT_CHARS) + '\n\n[Context truncated due to length...]';
      console.log(`${LOG_PREFIX} Document context truncated from ${documentContext.length} to ${MAX_CONTEXT_CHARS} chars`);
    }

    prompt += `\n\nUse the following document context to answer questions:\n\n${truncatedContext}`;
  }

  return prompt;
}

export async function* streamChat(
  options: ChatOptions
): AsyncGenerator<string, void, unknown> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting streaming chat, model: ${MODEL}`);

  try {
    const openai = getClient();

    const messages: ChatMessage[] = [
      { role: 'system', content: buildSystemPrompt(options.documentContext) },
      ...options.messages,
    ];

    console.log(`${LOG_PREFIX} Total messages: ${messages.length}`);

    const stream = await openai.chat.completions.create({
      model: MODEL,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      stream: true,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? MAX_TOKENS,
    });

    let fullResponse = '';
    let chunkCount = 0;

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullResponse += content;
        chunkCount++;
        yield content;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Stream completed in ${duration}ms, ${chunkCount} chunks, ${fullResponse.length} chars`);
  } catch (error) {
    console.error(`${LOG_PREFIX} Streaming chat failed:`, error);
    throw error;
  }
}

export async function chat(options: ChatOptions): Promise<string> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting non-streaming chat, model: ${MODEL}`);

  try {
    const openai = getClient();

    const messages: ChatMessage[] = [
      { role: 'system', content: buildSystemPrompt(options.documentContext) },
      ...options.messages,
    ];

    const response = await openai.chat.completions.create({
      model: MODEL,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? MAX_TOKENS,
    });

    const content = response.choices[0]?.message?.content || '';
    const duration = Date.now() - startTime;

    console.log(`${LOG_PREFIX} Chat completed in ${duration}ms, response length: ${content.length}`);

    return content;
  } catch (error) {
    console.error(`${LOG_PREFIX} Non-streaming chat failed:`, error);
    throw error;
  }
}

export function getModel(): string {
  return MODEL;
}

export function getMaxTokens(): number {
  return MAX_TOKENS;
}
