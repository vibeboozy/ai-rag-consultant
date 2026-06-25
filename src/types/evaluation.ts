/**
 * ANCHOR: types_evaluation
 * PURPOSE: RAG evaluation types using Ragas framework
 */

export type EvaluationStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface EvaluationMetrics {
  answer_correctness: number;
  answer_similarity: number;
  answer_relevancy: number;
  context_precision: number;
  context_recall: number;
  faithfulness: number;
}

export interface EvaluationResult {
  id: string;
  documentId: string;
  status: EvaluationStatus;
  score: number;
  metrics: EvaluationMetrics;
  testQuestions: TestQuestion[];
  error?: string;
  durationSeconds: number;
  createdAt: Date;
  completedAt?: Date;
}

export interface TestQuestion {
  question: string;
  answer: string;
  context: string[];
  retrieved_contexts: string[][];
  generatedAnswer: string;
}

export interface EvaluationRequest {
  documentId: string;
  testQuestions?: TestQuestion[];
  generateQuestions?: boolean;
  questionCount?: number;
}

export interface EvaluationResponse {
  id: string;
  documentId: string;
  status: EvaluationStatus;
  score: number;
  metrics: EvaluationMetrics;
  testQuestions: TestQuestion[];
  error?: string;
}

export interface EvaluationProgress {
  evaluationId: string;
  status: EvaluationStatus;
  progress: number;
  currentStep: string;
  metrics?: Partial<EvaluationMetrics>;
}

export interface EvaluationSummary {
  totalEvaluations: number;
  averageScore: number;
  scoreGrade: 'excellent' | 'good' | 'fair' | 'poor';
  metricsSummary: EvaluationMetrics;
}

export function calculateOverallScore(metrics: EvaluationMetrics): number {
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

export function getScoreGrade(score: number): 'excellent' | 'good' | 'fair' | 'poor' {
  if (score >= 0.8) return 'excellent';
  if (score >= 0.6) return 'good';
  if (score >= 0.4) return 'fair';
  return 'poor';
}

export function getScoreColor(score: number): string {
  if (score >= 0.8) return 'text-success';
  if (score >= 0.6) return 'text-primary';
  if (score >= 0.4) return 'text-warning';
  return 'text-destructive';
}