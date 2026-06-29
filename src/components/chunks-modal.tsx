/**
 * ANCHOR: component_chunks_modal
 * PURPOSE: Modal displaying retrieved chunks with similarity scores used for RAG response
 * Dependencies: react, lucide-react, types
 * CRITICAL:
 *   - Display chunks sorted by similarity score
 *   - Show score as percentage and visual indicator
 */

'use client';

import { useState } from 'react';
import { X, FileText, ChevronDown, ChevronUp, Layers } from 'lucide-react';
import type { VectorChunk } from '@/services/vector';

interface ChunksModalProps {
  isOpen: boolean;
  onClose: () => void;
  chunks: VectorChunk[];
  question: string;
}

function getScoreColor(score: number): string {
  if (score >= 0.8) return 'text-success';
  if (score >= 0.6) return 'text-primary';
  if (score >= 0.4) return 'text-warning';
  return 'text-destructive';
}

function getScoreBgColor(score: number): string {
  if (score >= 0.8) return 'bg-success/15';
  if (score >= 0.6) return 'bg-primary/15';
  if (score >= 0.4) return 'bg-warning/15';
  return 'bg-destructive/15';
}

function ScoreBar({ score }: { score: number }) {
  const percentage = Math.round(score * 100);
  const colorClass = getScoreColor(score);
  const bgColorClass = getScoreBgColor(score);

  return (
    <div className="flex items-center gap-3">
      <div className={`inline-flex items-center gap-1 px-2 py-1 rounded ${bgColorClass}`}>
        <span className={`text-xs font-semibold ${colorClass}`}>
          {percentage}%
        </span>
      </div>
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${bgColorClass.replace('/15', '')}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function ChunkAccordion({ chunk, index }: { chunk: VectorChunk; index: number }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className={`text-xs font-medium ${getScoreColor(chunk.score ?? 0)}`}>
            #{index + 1}
          </span>
          {chunk.pageNumber && (
            <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
              стр. {chunk.pageNumber}
            </span>
          )}
          <span className="text-sm truncate flex-1">
            {chunk.content.substring(0, 80)}...
          </span>
        </div>
        <div className="flex items-center gap-2 ml-2">
          {chunk.score !== undefined && (
            <span className={`text-xs font-medium ${getScoreColor(chunk.score)}`}>
              {Math.round(chunk.score * 100)}%
            </span>
          )}
          {isOpen ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
          )}
        </div>
      </button>
      {isOpen && (
        <div className="p-3 bg-card space-y-3">
          <div>
            <ScoreBar score={chunk.score ?? 0} />
          </div>
          <div>
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Содержимое чанка
            </span>
            <p className="text-sm mt-1 whitespace-pre-wrap">{chunk.content}</p>
          </div>
          {chunk.metadata && (
            <div className="text-xs text-muted-foreground">
              Позиция в документе: символы {chunk.metadata.startIndex as number} - {chunk.metadata.endIndex as number}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ChunksModal({ isOpen, onClose, chunks, question }: ChunksModalProps) {
  const sortedChunks = [...chunks].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const averageScore = chunks.length > 0
    ? chunks.reduce((sum, c) => sum + (c.score ?? 0), 0) / chunks.length
    : 0;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-3xl max-h-[90vh] mx-4 bg-card rounded-xl border border-border shadow-xl overflow-hidden flex flex-col animate-fade-in">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
              <Layers className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Использованные чанки</h2>
              <p className="text-xs text-muted-foreground truncate max-w-[300px]">
                Основа для ответа ИИ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-4 bg-muted/30 rounded-lg space-y-3">
            <div>
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Ваш вопрос
              </span>
              <p className="text-sm mt-1 font-medium">{question}</p>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Найдено чанков: {chunks.length}
              </span>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Средняя точность:</span>
                <span className={`text-sm font-semibold ${getScoreColor(averageScore)}`}>
                  {Math.round(averageScore * 100)}%
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileText className="h-4 w-4" />
              <span>Чанки (отсортированы по точности)</span>
            </div>
            {sortedChunks.map((chunk, index) => (
              <ChunkAccordion key={chunk.id} chunk={chunk} index={index} />
            ))}
          </div>

          <div className="p-3 bg-muted/20 rounded-lg">
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <span className="font-medium">Примечание:</span>
              <span>
                Точность (score) показывает, насколько данный чанок релевантен вашему вопросу.
                Чем выше точность, тем больше информации из этого чанка было использовано для формирования ответа.
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-border">
          <button onClick={onClose} className="btn btn-secondary w-full">
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}