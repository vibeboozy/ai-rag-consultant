/**
 * ANCHOR: api_evaluate
 * PURPOSE: Trigger RAG evaluation using Ragas metrics
 * Dependencies: ragas-eval, prisma, types
 * CRITICAL:
 *   - Only allow evaluation of completed documents
 *   - Return evaluation results with detailed metrics
 *   - DO: Run evaluation asynchronously
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { runEvaluation, getEvaluation } from '@/services/ragas-eval';
import { getDocument } from '@/services/document';

const LOG_PREFIX = '[API:Evaluate]';

const EvaluateRequestSchema = z.object({
  documentId: z.string().uuid(),
  questionCount: z.number().int().min(1).max(20).optional().default(5),
});

const GetEvaluationSchema = z.object({
  documentId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received evaluation request`);

  try {
    const body = await request.json();
    const parsed = EvaluateRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          data: null,
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.errors.map((e) => e.message).join(', '),
          },
        },
        { status: 400 }
      );
    }

    const { documentId, questionCount } = parsed.data;

    const document = await getDocument(documentId);
    if (!document) {
      return NextResponse.json(
        {
          data: null,
          error: { code: 'NOT_FOUND', message: 'Документ не найден' },
        },
        { status: 404 }
      );
    }

    if (document.status !== 'COMPLETED') {
      return NextResponse.json(
        {
          data: null,
          error: {
            code: 'INVALID_STATE',
            message: 'Можно оценивать только готовые документы',
          },
        },
        { status: 400 }
      );
    }

    console.log(`${LOG_PREFIX} Starting evaluation for document: ${documentId}`);

    runEvaluation(documentId, questionCount).catch((error) => {
      console.error(`${LOG_PREFIX} Evaluation error:`, error);
    });

    return NextResponse.json({
      data: {
        message: 'Оценка запущена',
        documentId,
        estimatedTime: `${questionCount * 10}-${questionCount * 15} секунд`,
      },
      error: null,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Evaluation request failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'EVAL_FAILED', message: 'Не удалось запустить оценку' },
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  console.log(`${LOG_PREFIX} Received evaluation status request`);

  try {
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get('documentId');

    const parsed = GetEvaluationSchema.safeParse({ documentId });
    if (!parsed.success || !documentId) {
      return NextResponse.json(
        {
          data: null,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Требуется валидный documentId',
          },
        },
        { status: 400 }
      );
    }

    const evaluation = await getEvaluation(documentId);

    if (!evaluation) {
      return NextResponse.json({
        data: null,
        error: { code: 'NOT_FOUND', message: 'Оценка не найдена' },
      });
    }

    const response = {
      id: evaluation.id,
      documentId: evaluation.documentId,
      status: evaluation.status,
      score: evaluation.score,
      metrics: {
        answer_correctness: evaluation.answerCorrectness,
        answer_similarity: evaluation.answerSimilarity,
        answer_relevancy: evaluation.answerRelevancy,
        context_precision: evaluation.contextPrecision,
        context_recall: evaluation.contextRecall,
        faithfulness: evaluation.faithfulness,
      },
      testQuestions: evaluation.testQuestions as Array<{
        question: string;
        answer: string;
        generatedAnswer?: string;
      }>,
      error: evaluation.error,
      durationSeconds: evaluation.durationSeconds,
      createdAt: evaluation.createdAt.toISOString(),
      completedAt: evaluation.completedAt?.toISOString() || null,
    };

    const duration = Date.now() - startTime;
    console.log(`${LOG_PREFIX} Evaluation retrieved in ${duration}ms`);

    return NextResponse.json({
      data: response,
      error: null,
    });
  } catch (error) {
    console.error(`${LOG_PREFIX} Get evaluation failed:`, error);
    return NextResponse.json(
      {
        data: null,
        error: { code: 'FETCH_FAILED', message: 'Не удалось получить оценку' },
      },
      { status: 500 }
    );
  }
}