/**
 * ANCHOR: component_evaluation_modal
 * PURPOSE: Modal for running RAG evaluation with progress tracking and results display
 * Dependencies: react, lucide-react, types
 * CRITICAL:
 *   - Shows evaluation progress
 *   - Displays detailed metrics
 *   - Run evaluation with custom question count
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Play,
  CheckCircle,
  XCircle,
  Loader2,
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Clock,
} from 'lucide-react';
import type { EvaluationStatus, EvaluationMetrics } from '@/types/evaluation';

interface EvaluationModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string;
  documentName: string;
}

interface EvaluationData {
  id: string;
  status: EvaluationStatus;
  score: number;
  metrics: EvaluationMetrics;
  testQuestions: Array<{
    question: string;
    answer: string;
    generatedAnswer?: string;
  }>;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

const initialMetrics: EvaluationMetrics = {
  answer_correctness: 0,
  answer_similarity: 0,
  answer_relevancy: 0,
  context_precision: 0,
  context_recall: 0,
  faithfulness: 0,
};

const metricLabels: Record<keyof EvaluationMetrics, string> = {
  answer_correctness: 'Answer Correctness',
  answer_similarity: 'Answer Similarity',
  answer_relevancy: 'Answer Relevancy',
  context_precision: 'Context Precision',
  context_recall: 'Context Recall',
  faithfulness: 'Faithfulness',
};

const metricDescriptions: Record<keyof EvaluationMetrics, string> = {
  answer_correctness: 'How accurately does the generated answer match the ground truth?',
  answer_similarity: 'How semantically similar is the generated answer to the ground truth?',
  answer_relevancy: 'How relevant is the generated answer to the question?',
  context_precision: 'How precise and relevant are the retrieved contexts?',
  context_recall: 'How well do the retrieved contexts cover the information needed?',
  faithfulness: 'How faithful is the generated answer to the retrieved contexts?',
};

function getScoreGrade(score: number): { label: string; color: string; bgColor: string } {
  if (score >= 0.8) return { label: 'Excellent', color: 'text-success', bgColor: 'bg-success/15' };
  if (score >= 0.6) return { label: 'Good', color: 'text-primary', bgColor: 'bg-primary/15' };
  if (score >= 0.4) return { label: 'Fair', color: 'text-warning', bgColor: 'bg-warning/15' };
  return { label: 'Poor', color: 'text-destructive', bgColor: 'bg-destructive/15' };
}

function getStatusInfo(status: EvaluationStatus): { icon: React.ReactNode; label: string; color: string } {
  switch (status) {
    case 'PENDING':
      return { icon: <Clock className="h-4 w-4" />, label: 'Pending', color: 'text-muted-foreground' };
    case 'RUNNING':
      return { icon: <Loader2 className="h-4 w-4 animate-spin" />, label: 'Running', color: 'text-primary' };
    case 'COMPLETED':
      return { icon: <CheckCircle className="h-4 w-4" />, label: 'Completed', color: 'text-success' };
    case 'FAILED':
      return { icon: <XCircle className="h-4 w-4" />, label: 'Failed', color: 'text-destructive' };
    default:
      return { icon: <Clock className="h-4 w-4" />, label: 'Unknown', color: 'text-muted-foreground' };
  }
}

function MetricBar({ label, value, description }: { label: string; value: number; description: string }) {
  const percentage = Math.round(value * 100);
  const grade = getScoreGrade(value);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${grade.color}`}>{percentage}%</span>
        </div>
      </div>
      <div className="progress-bar">
        <div
          className="progress-bar-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

function QuestionAccordion({ question, index }: { question: EvaluationData['testQuestions'][0]; index: number }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-xs font-medium text-muted-foreground">
            Q{index + 1}
          </span>
          <span className="text-sm truncate">{question.question}</span>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        )}
      </button>
      {isOpen && (
        <div className="p-3 space-y-3 bg-card">
          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Ground Truth
            </span>
            <p className="text-sm mt-1">{question.answer}</p>
          </div>
          {question.generatedAnswer && (
            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Generated Answer
              </span>
              <p className="text-sm mt-1">{question.generatedAnswer}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EvaluationModal({ isOpen, onClose, documentId, documentName }: EvaluationModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState(5);
  const [showResults, setShowResults] = useState(false);

  const fetchEvaluation = useCallback(async () => {
    try {
      const response = await fetch(`/api/evaluate?documentId=${documentId}`);
      const data = await response.json();

      if (data.error) {
        setError(data.error.message);
        setEvaluation(null);
        return;
      }

      if (data.data) {
        setEvaluation(data.data);
        if (data.data.status === 'COMPLETED') {
          setShowResults(true);
        }
      } else {
        setEvaluation(null);
        setShowResults(false);
      }
    } catch {
      setError('Failed to fetch evaluation');
      setEvaluation(null);
    }
  }, [documentId]);

  useEffect(() => {
    if (isOpen && documentId) {
      fetchEvaluation();
    }
  }, [isOpen, documentId, fetchEvaluation]);

  useEffect(() => {
    setEvaluation(null);
    setError(null);
    setShowResults(false);
    setIsEvaluating(false);
    setIsLoading(false);
  }, [documentId]);

  useEffect(() => {
    if (!isOpen || !evaluation || evaluation.status !== 'RUNNING') return;

    const interval = setInterval(() => {
      fetchEvaluation();
    }, 3000);

    return () => clearInterval(interval);
  }, [isOpen, evaluation?.status, fetchEvaluation]);

  const startEvaluation = async () => {
    setIsLoading(true);
    setError(null);
    setIsEvaluating(true);

    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, questionCount }),
      });

      const data = await response.json();

      if (data.error) {
        setError(data.error.message);
        setIsEvaluating(false);
        return;
      }

      await fetchEvaluation();
    } catch {
      setError('Failed to start evaluation');
      setIsEvaluating(false);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const statusInfo = evaluation ? getStatusInfo(evaluation.status) : null;
  const scoreGrade = evaluation ? getScoreGrade(evaluation.score) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-2xl max-h-[90vh] mx-4 bg-card rounded-xl border border-border shadow-xl overflow-hidden flex flex-col animate-fade-in">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">RAG Evaluation</h2>
              <p className="text-xs text-muted-foreground truncate max-w-[200px]">{documentName}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted/50 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!evaluation && !isEvaluating && (
            <div className="space-y-4">
              <div className="p-4 bg-muted/30 rounded-lg">
                <h3 className="text-sm font-medium mb-2">About RAG Evaluation</h3>
                <p className="text-xs text-muted-foreground mb-3">
                  Evaluation uses Ragas metrics to assess your RAG pipeline quality. It generates
                  test questions from your document, runs them through the RAG pipeline, and
                  evaluates the responses using LLM-as-judge.
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-success" />
                    <span>Answer Correctness</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-success" />
                    <span>Context Precision</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-success" />
                    <span>Faithfulness</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle className="h-3 w-3 text-success" />
                    <span>Answer Relevancy</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Number of Test Questions</label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="input"
                >
                  {[3, 5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  More questions = more accurate evaluation but takes longer
                </p>
              </div>

              <button
                onClick={startEvaluation}
                disabled={isLoading}
                className="btn btn-primary w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Start Evaluation
                  </>
                )}
              </button>
            </div>
          )}

          {isEvaluating && !evaluation && (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
              <p className="text-sm font-medium">Starting evaluation...</p>
              <p className="text-xs text-muted-foreground mt-1">
                This may take a few seconds
              </p>
            </div>
          )}

          {evaluation && evaluation.status === 'RUNNING' && (
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-3 p-4">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-sm font-medium">Evaluation in progress...</span>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Progress</span>
                  <span>{Math.round(evaluation.score * 100)}%</span>
                </div>
                <div className="progress-bar">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${evaluation.score * 100}%` }}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground text-center">
                Running RAG pipeline and evaluating responses. This typically takes 30-60 seconds.
              </p>
            </div>
          )}

          {evaluation && evaluation.status === 'FAILED' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                <XCircle className="h-5 w-5 text-destructive" />
                <div>
                  <p className="text-sm font-medium text-destructive">Evaluation Failed</p>
                  <p className="text-xs text-muted-foreground">{evaluation.error}</p>
                </div>
              </div>
              <button
                onClick={startEvaluation}
                className="btn btn-secondary w-full"
              >
                <RotateCcw className="h-4 w-4" />
                Retry Evaluation
              </button>
            </div>
          )}

          {evaluation && evaluation.status === 'COMPLETED' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-success" />
                  <span className="text-sm font-medium">Evaluation Complete</span>
                </div>
                <button
                  onClick={startEvaluation}
                  className="btn btn-ghost text-xs"
                >
                  <RotateCcw className="h-3 w-3" />
                  Re-run
                </button>
              </div>

              <div className="p-4 bg-muted/30 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium">Overall Score</span>
                  <span className={`text-2xl font-bold ${scoreGrade?.color}`}>
                    {(evaluation.score * 100).toFixed(0)}%
                  </span>
                </div>
                <div className={`inline-flex items-center gap-1 px-2 py-1 rounded ${scoreGrade?.bgColor}`}>
                  <span className={`text-xs font-medium ${scoreGrade?.color}`}>
                    {scoreGrade?.label}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                {Object.entries(evaluation.metrics).map(([key, value]) => (
                  <MetricBar
                    key={key}
                    label={metricLabels[key as keyof EvaluationMetrics]}
                    value={value}
                    description={metricDescriptions[key as keyof EvaluationMetrics]}
                  />
                ))}
              </div>

              {evaluation.testQuestions.length > 0 && (
                <div className="space-y-2">
                  <button
                    onClick={() => setShowResults(!showResults)}
                    className="flex items-center gap-2 text-sm font-medium"
                  >
                    <BarChart3 className="h-4 w-4" />
                    Test Questions & Answers ({evaluation.testQuestions.length})
                    {showResults ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showResults && (
                    <div className="space-y-2 pt-2">
                      {evaluation.testQuestions.map((q, i) => (
                        <QuestionAccordion key={i} question={q} index={i} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-3 p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-border">
          <button onClick={onClose} className="btn btn-secondary w-full">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}