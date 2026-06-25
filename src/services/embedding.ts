/**
 * ANCHOR: service_embedding
 * PURPOSE: Text embedding generation using OpenAI compatible API
 * Dependencies: openai, types
 * CRITICAL:
 *   - Use llama-nemotron-embed-vl-1b-v2:free model (1024 dimensions)
 *   - Cache embeddings when possible
 *   - DO: Truncate long texts to model limits
 *   - DONT: Embed empty or whitespace-only text
 */

import OpenAI from 'openai';

const LOG_PREFIX = '[EMBEDDING]';

const EMBEDDING_MODEL = 'llama-nemotron-embed-vl-1b-v2:free';
const VECTOR_SIZE = 2048;
const MAX_TOKENS = 8192;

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

    console.log(`${LOG_PREFIX} OpenAI client initialized with OpenRouter`);
  }
  return client;
}

function truncateText(text: string): string {
  const words = text.split(/\s+/);
  let result = '';
  let tokenCount = 0;

  for (const word of words) {
    const wordTokens = Math.ceil(word.length / 4);
    if (tokenCount + wordTokens > MAX_TOKENS) {
      break;
    }
    result += (result ? ' ' : '') + word;
    tokenCount += wordTokens;
  }

  return result.trim();
}

export async function embedText(text: string): Promise<number[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting embedding for text of length ${text.length}`);

  if (!text || !text.trim()) {
    console.warn(`${LOG_PREFIX} Empty text provided, returning zero vector`);
    return new Array(VECTOR_SIZE).fill(0);
  }

  try {
    const openai = getClient();
    const truncatedText = truncateText(text);

    if (truncatedText.length < text.length) {
      console.log(`${LOG_PREFIX} Text truncated from ${text.length} to ${truncatedText.length} chars`);
    }

    const response = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: truncatedText,
      encoding_format: 'float',
    });

    const embedding = response.data[0]?.embedding;

    if (!embedding) {
      throw new Error('No embedding returned from API');
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Embedding generated successfully in ${duration}ms, vector size: ${embedding.length}`);

    return embedding;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to generate embedding:`, error);
    throw error;
  }
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting batch embedding for ${texts.length} texts`);

  const nonEmptyTexts = texts.filter((t) => t && t.trim());
  console.log(`${LOG_PREFIX} Filtered to ${nonEmptyTexts.length} non-empty texts`);

  if (nonEmptyTexts.length === 0) {
    return texts.map(() => new Array(VECTOR_SIZE).fill(0));
  }

  try {
    const openai = getClient();
    const truncatedTexts = nonEmptyTexts.map(truncateText);

    let response;
    try {
      response = await openai.embeddings.create({
        model: EMBEDDING_MODEL,
        input: truncatedTexts,
        encoding_format: 'float',
      });
    } catch (apiError) {
      console.error(`${LOG_PREFIX} OpenAI API call failed:`, apiError);
      const errorMessage = apiError instanceof Error ? apiError.message : 'Unknown API error';
      throw new Error(`Embeddings API error: ${errorMessage}`);
    }

    if (!response) {
      console.error(`${LOG_PREFIX} Empty response from API`);
      throw new Error('Empty response from embeddings API');
    }

    if ('error' in response && response.error) {
      console.error(`${LOG_PREFIX} API returned error:`, response.error);
      throw new Error(`Embeddings API error: ${JSON.stringify(response.error)}`);
    }

    if (!response.data || !Array.isArray(response.data)) {
      console.error(`${LOG_PREFIX} Invalid API response structure:`, JSON.stringify(response, null, 2));
      throw new Error('Invalid response from embeddings API: missing data array');
    }

    if (response.data.length !== truncatedTexts.length) {
      console.warn(`${LOG_PREFIX} Response data length (${response.data.length}) differs from input length (${truncatedTexts.length})`);
    }

    const embeddings = response.data.map((d) => d.embedding);

    const result: number[][] = [];
    let embeddingIndex = 0;

    for (let i = 0; i < texts.length; i++) {
      if (texts[i] && texts[i].trim()) {
        result.push(embeddings[embeddingIndex++] || new Array(VECTOR_SIZE).fill(0));
      } else {
        result.push(new Array(VECTOR_SIZE).fill(0));
      }
    }

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Batch embeddings generated successfully in ${duration}ms`);

    return result;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to generate batch embeddings:`, error);
    throw error;
  }
}

export function getEmbeddingModel(): string {
  return EMBEDDING_MODEL;
}

export function getVectorSize(): number {
  return VECTOR_SIZE;
}
