/**
 * ANCHOR: service_ragas_eval
 * PURPOSE: RAG evaluation using Ragas-like metrics computed via LLM
 * Dependencies: prisma, embedding, vector, llm, types
 * CRITICAL:
 *   - Generate test questions from document content
 *   - Run RAG pipeline and evaluate with LLM-as-judge
 *   - Store metrics in database
 */

import { prisma } from '@/lib/prisma';
import { embedText, embedBatch } from './embedding';
import { searchChunks, getAllChunks, VectorChunk } from './vector';
import { chat } from './llm';
import type { EvaluationMetrics, TestQuestion, EvaluationStatus } from '@/types/evaluation';

const LOG_PREFIX = '[RAGAS_EVAL]';

const EVALUATION_PROMPT = `You are an expert RAG system evaluator. Evaluate the following RAG response against the ground truth and context.

Question: {question}
Ground Truth Answer: {ground_truth}
Retrieved Context: {context}
Generated Answer: {generated_answer}

Evaluate the following metrics on a scale of 0 to 1:

1. Answer Correctness (0-1): How accurately does the generated answer match the ground truth?
2. Answer Similarity (0-1): How semantically similar is the generated answer to the ground truth?
3. Answer Relevancy (0-1): How relevant is the generated answer to the question?
4. Context Precision (0-1): How precise and relevant are the retrieved contexts?
5. Context Recall (0-1): How well do the retrieved contexts cover the information needed to answer?
6. Faithfulness (0-1): How faithful is the generated answer to the retrieved contexts (no hallucinations)?

Provide your evaluation in the following JSON format ONLY (no other text):
{{
  "answer_correctness": 0.0-1.0,
  "answer_similarity": 0.0-1.0,
  "answer_relevancy": 0.0-1.0,
  "context_precision": 0.0-1.0,
  "context_recall": 0.0-1.0,
  "faithfulness": 0.0-1.0,
  "reasoning": "brief explanation of each score"
}}`;

const QUESTION_GENERATION_PROMPT = `Based on the following document content, generate {count} concise test questions that can be answered from this document.

Requirements:
- Questions should be specific and answerable from the document
- Include different types: factual, conceptual, and procedural
- Focus on important information that a RAG system should retrieve accurately

Document content:
{content}

Provide questions in JSON format:
{{
  "questions": [
    {{ "question": "...", "answer": "..." }},
    ...
  ]
}}`;

interface GeneratedQuestions {
  questions: Array<{ question: string; answer: string }>;
}

export async function generateTestQuestions(
  documentId: string,
  questionCount: number = 5
): Promise<TestQuestion[]> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Generating ${questionCount} test questions for document: ${documentId}`);

  try {
    const chunks = await getAllChunks(documentId);

    if (chunks.length === 0) {
      throw new Error('No chunks found for document');
    }

    const content = chunks.map((c) => c.content).join('\n\n');

    const prompt = QUESTION_GENERATION_PROMPT
      .replace('{count}', String(questionCount))
      .replace('{content}', content.slice(0, 15000));

    const response = await chat({
      messages: [{ role: 'user' as const, content: prompt }],
      temperature: 0.3,
      maxTokens: 2000,
    });

    let parsed: GeneratedQuestions;
    try {
      const jsonMatch = response.match(/\{[\s\S]*"questions"[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch {
      console.warn(`${LOG_PREFIX} Failed to parse generated questions, using defaults`);
      return createDefaultQuestions(chunks, questionCount);
    }

    const testQuestions: TestQuestion[] = parsed.questions.slice(0, questionCount).map((q) => ({
      question: q.question,
      answer: q.answer,
      context: chunks.map((c) => c.content),
      retrieved_contexts: [],
      generatedAnswer: '',
    }));

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Generated ${testQuestions.length} questions in ${duration}ms`);

    return testQuestions;
  } catch (error) {
    console.error(`${LOG_PREFIX} Failed to generate test questions:`, error);
    throw error;
  }
}

function createDefaultQuestions(chunks: VectorChunk[], count: number): TestQuestion[] {
  const questions: TestQuestion[] = [];
  const sampleChunks = chunks.slice(0, Math.min(count, chunks.length));

  for (let i = 0; i < sampleChunks.length; i++) {
    const chunk = sampleChunks[i];
    const sentences = chunk.content.split(/[.!?]+/).filter((s) => s.trim().length > 20);

    if (sentences.length > 0) {
      const sentence = sentences[0].trim();
      questions.push({
        question: `What is described in this section: "${sentence.slice(0, 50)}..."?`,
        answer: sentence,
        context: [chunk.content],
        retrieved_contexts: [],
        generatedAnswer: '',
      });
    }
  }

  return questions;
}

async function runRAGPipeline(
  documentId: string,
  question: string
): Promise<{ answer: string; contexts: string[] }> {
  console.log(`${LOG_PREFIX} Running RAG pipeline for question: ${question.slice(0, 50)}...`);

  const queryVector = await embedText(question);
  const retrievedChunks = await searchChunks(queryVector, documentId, 5);

  const context = retrievedChunks.map((c) => c.content).join('\n\n');

  const systemPrompt = `You are a helpful AI assistant answering questions about uploaded documents.
Only answer based on the provided context. If not enough information, say so.

Context:
${context}`;

  const answer = await chat({
    messages: [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: question },
    ],
    temperature: 0.3,
    maxTokens: 500,
  });

  return {
    answer,
    contexts: retrievedChunks.map((c) => c.content),
  };
}

async function evaluateResponse(
  question: string,
  groundTruth: string,
  context: string[],
  generatedAnswer: string
): Promise<EvaluationMetrics> {
  console.log(`${LOG_PREFIX} Evaluating response for question: ${question.slice(0, 50)}...`);

  const contextStr = context.join('\n\n---\n\n');
  const truncatedContext = contextStr.length > 8000 ? contextStr.slice(0, 8000) + '...' : contextStr;

  const prompt = EVALUATION_PROMPT
    .replace('{question}', question)
    .replace('{ground_truth}', groundTruth)
    .replace('{context}', truncatedContext)
    .replace('{generated_answer}', generatedAnswer);

  const response = await chat({
    messages: [{ role: 'user' as const, content: prompt }],
    temperature: 0.1,
    maxTokens: 1000,
  });

  try {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        answer_correctness: clampScore(parsed.answer_correctness),
        answer_similarity: clampScore(parsed.answer_similarity),
        answer_relevancy: clampScore(parsed.answer_relevancy),
        context_precision: clampScore(parsed.context_precision),
        context_recall: clampScore(parsed.context_recall),
        faithfulness: clampScore(parsed.faithfulness),
      };
    }
  } catch {
    console.warn(`${LOG_PREFIX} Failed to parse evaluation response, using defaults`);
  }

  return {
    answer_correctness: 0,
    answer_similarity: 0,
    answer_relevancy: 0,
    context_precision: 0,
    context_recall: 0,
    faithfulness: 0,
  };
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function calculateOverallScore(metrics: EvaluationMetrics): number {
  const weights = {
    answer_correctness: 0.25,
    answer_similarity: 0.15,
    answer_relevancy: 0.20,
    context_precision: 0.15,
    context_recall: 0.15,
    faithfulness: 0.10,
  };

  return Object.entries(weights).reduce((sum, [key, weight]) => {
    return sum + (metrics[key as keyof EvaluationMetrics] || 0) * weight;
  }, 0);
}

export interface EvaluationResult {
  id: string;
  documentId: string;
  status: EvaluationStatus;
  score: number;
  metrics: EvaluationMetrics;
  testQuestions: TestQuestion[];
}

export async function runEvaluation(
  documentId: string,
  questionCount: number = 5,
  testQuestions?: TestQuestion[]
): Promise<EvaluationResult> {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Starting evaluation for document: ${documentId}`);

  const existing = await prisma.evaluationResult.findUnique({
    where: { documentId },
  });

  if (existing) {
    await prisma.evaluationResult.update({
      where: { documentId },
      data: { status: 'RUNNING' },
    });
  } else {
    await prisma.evaluationResult.create({
      data: {
        documentId,
        status: 'RUNNING',
        score: 0,
        answerCorrectness: 0,
        answerSimilarity: 0,
        answerRelevancy: 0,
        contextPrecision: 0,
        contextRecall: 0,
        faithfulness: 0,
        testQuestions: [],
      },
    });
  }

  try {
    const questions = testQuestions || await generateTestQuestions(documentId, questionCount);
    console.log(`${LOG_PREFIX} Using ${questions.length} test questions`);

    const updatedQuestions: TestQuestion[] = [];
    const allMetrics: EvaluationMetrics[] = [];

    for (let i = 0; i < questions.length; i++) {
      const tq = questions[i];
      console.log(`${LOG_PREFIX} Processing question ${i + 1}/${questions.length}`);

      const { answer, contexts } = await runRAGPipeline(documentId, tq.question);

      tq.retrieved_contexts = [contexts];
      tq.generatedAnswer = answer;

      const metrics = await evaluateResponse(
        tq.question,
        tq.answer,
        contexts,
        answer
      );

      allMetrics.push(metrics);
      updatedQuestions.push(tq);

      const progress = ((i + 1) / questions.length) * 100;
      const avgMetrics = averageMetrics(allMetrics);

      await prisma.evaluationResult.update({
        where: { documentId },
        data: {
          testQuestions: updatedQuestions as any,
          answerCorrectness: avgMetrics.answer_correctness,
          answerSimilarity: avgMetrics.answer_similarity,
          answerRelevancy: avgMetrics.answer_relevancy,
          contextPrecision: avgMetrics.context_precision,
          contextRecall: avgMetrics.context_recall,
          faithfulness: avgMetrics.faithfulness,
          score: calculateOverallScore(avgMetrics),
        },
      });
    }

    const finalMetrics = averageMetrics(allMetrics);
    const score = calculateOverallScore(finalMetrics);

    await prisma.evaluationResult.update({
      where: { documentId },
      data: {
        status: 'COMPLETED',
        score,
        answerCorrectness: finalMetrics.answer_correctness,
        answerSimilarity: finalMetrics.answer_similarity,
        answerRelevancy: finalMetrics.answer_relevancy,
        contextPrecision: finalMetrics.context_precision,
        contextRecall: finalMetrics.context_recall,
        faithfulness: finalMetrics.faithfulness,
        testQuestions: updatedQuestions as any,
        completedAt: new Date(),
      },
    });

    const evaluation = await prisma.evaluationResult.findUnique({
      where: { documentId },
    });

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Evaluation completed in ${duration}ms, score: ${score.toFixed(3)}`);

    return {
      id: evaluation!.id,
      documentId: evaluation!.documentId,
      status: 'COMPLETED',
      score: evaluation!.score,
      metrics: finalMetrics,
      testQuestions: updatedQuestions,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error(`${LOG_PREFIX} Evaluation failed: ${errorMessage}`);

    await prisma.evaluationResult.update({
      where: { documentId },
      data: {
        status: 'FAILED',
        error: errorMessage,
      },
    });

    throw error;
  }
}

function averageMetrics(metricsList: EvaluationMetrics[]): EvaluationMetrics {
  if (metricsList.length === 0) {
    return {
      answer_correctness: 0,
      answer_similarity: 0,
      answer_relevancy: 0,
      context_precision: 0,
      context_recall: 0,
      faithfulness: 0,
    };
  }

  const sum = metricsList.reduce(
    (acc, m) => ({
      answer_correctness: acc.answer_correctness + m.answer_correctness,
      answer_similarity: acc.answer_similarity + m.answer_similarity,
      answer_relevancy: acc.answer_relevancy + m.answer_relevancy,
      context_precision: acc.context_precision + m.context_precision,
      context_recall: acc.context_recall + m.context_recall,
      faithfulness: acc.faithfulness + m.faithfulness,
    }),
    { answer_correctness: 0, answer_similarity: 0, answer_relevancy: 0, context_precision: 0, context_recall: 0, faithfulness: 0 }
  );

  const count = metricsList.length;
  return {
    answer_correctness: sum.answer_correctness / count,
    answer_similarity: sum.answer_similarity / count,
    answer_relevancy: sum.answer_relevancy / count,
    context_precision: sum.context_precision / count,
    context_recall: sum.context_recall / count,
    faithfulness: sum.faithfulness / count,
  };
}

export async function getEvaluation(documentId: string) {
  return prisma.evaluationResult.findUnique({
    where: { documentId },
  });
}

export async function deleteEvaluation(documentId: string): Promise<void> {
  await prisma.evaluationResult.delete({
    where: { documentId },
  });
}