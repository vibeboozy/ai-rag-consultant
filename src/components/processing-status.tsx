/**
 * ANCHOR: component_processing_status
 * PURPOSE: Display document processing status with progress indicators
 * Dependencies: react, lucide-react, types
 * CRITICAL:
 *   - Show granular status (parsing, chunking, embedding, indexing)
 *   - Animate progress transitions
 */

'use client';

import { CheckCircle, Circle, Loader2, XCircle, Activity, FileText } from 'lucide-react';
import type { DocumentStatus } from '@/stores/document-store';
import type { Document } from '@/stores/document-store';

interface ProcessingStatusProps {
  documents: Document[];
}

const statusSteps: { key: DocumentStatus; label: string; description: string }[] = [
  { key: 'pending', label: 'В очереди', description: 'Ожидание в очереди' },
  { key: 'parsing', label: 'Парсинг', description: 'Извлечение текста' },
  { key: 'chunking', label: 'Разделение', description: 'Разбиение контента' },
  { key: 'embedding', label: 'Эмбеддинг', description: 'Создание векторов' },
  { key: 'indexing', label: 'Индексация', description: 'Построение поискового индекса' },
  { key: 'completed', label: 'Готово', description: 'Доступно для чата' },
];

function getStepStatus(current: DocumentStatus | null, step: DocumentStatus): 'completed' | 'active' | 'pending' {
  if (!current) return 'pending';

  const statusOrder: DocumentStatus[] = ['pending', 'parsing', 'chunking', 'embedding', 'indexing', 'completed'];
  const currentLower = current.toLowerCase() as DocumentStatus;
  const currentIndex = statusOrder.indexOf(currentLower);

  if (current === 'failed') return 'pending';

  const stepLower = step.toLowerCase() as DocumentStatus;
  const stepIndex = statusOrder.indexOf(stepLower);

  if (stepIndex === -1) return 'pending';
  if (stepIndex < currentIndex) return 'completed';
  if (stepIndex === currentIndex) return 'active';
  return 'pending';
}

function getOverallProgress(status: DocumentStatus | null): number {
  if (!status) return 0;
  if (status === 'failed') return 0;
  const statusOrder = ['pending', 'parsing', 'chunking', 'embedding', 'indexing', 'completed'];
  const statusLower = status.toLowerCase() as DocumentStatus;
  const index = statusOrder.indexOf(statusLower);
  if (index === -1) return 0;
  return Math.round((index / (statusOrder.length - 1)) * 100);
}

function getActiveProcessingDocument(documents: Document[]): Document | null {
  const processingStates: DocumentStatus[] = ['pending', 'parsing', 'chunking', 'embedding', 'indexing'];
  return documents.find(doc => processingStates.includes(doc.status)) || null;
}

export function ProcessingStatus({ documents }: ProcessingStatusProps) {
  const activeDoc = getActiveProcessingDocument(documents);
  const failedDoc = documents.find(doc => doc.status === 'failed');
  const completedDoc = documents.find(doc => doc.status === 'completed');

  if (!activeDoc && failedDoc && !completedDoc) {
    return (
      <div className="card animate-fade-in">
        <div className="card-header">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-destructive" />
            <h3 className="font-semibold">Ошибка обработки</h3>
          </div>
        </div>
        <div className="card-content">
          <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-destructive/20 flex items-center justify-center">
                <XCircle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="font-medium text-destructive w-[300px] overflow-hidden text-ellipsis">{failedDoc.filename}</p>
                <p className="text-sm text-muted-foreground">
                  {failedDoc.error || 'Ошибка обработки документа. Пожалуйста, попробуйте снова.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!activeDoc) {
    return (
      <div className="card animate-fade-in">
        <div className="card-header">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-semibold">Обработка</h3>
          </div>
        </div>
        <div className="card-content">
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <Circle className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">Нет обрабатываемых документов</p>
            <p className="text-xs text-muted-foreground/70 mt-1">
              Загрузите документ, чтобы начать
            </p>
          </div>
        </div>
      </div>
    );
  }

  const status = activeDoc.status;
  const progress = getOverallProgress(status);
  const filename = activeDoc.filename;

  return (
    <div className="card animate-fade-in">
      <div className="card-header">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <h3 className="font-semibold">Обработка</h3>
          </div>
          <span className="badge badge-primary">{progress}%</span>
        </div>
      </div>
      <div className="card-content">
        <div className="flex items-center gap-2 mb-4 p-2 rounded-lg bg-muted/30">
          <FileText className="h-4 w-4 text-primary flex-shrink-0" />
          <span className="text-sm font-medium truncate">{filename}</span>
        </div>

        <div className="progress-bar mb-6">
          <div
            className="progress-bar-fill"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="space-y-3">
          {statusSteps.map(({ key, label, description }) => {
            const stepStatus = getStepStatus(status, key);

            return (
              <div key={key} className="flex items-center gap-3">
                <div className="relative flex-shrink-0">
                  {stepStatus === 'completed' && (
                    <div className="w-6 h-6 rounded-full bg-success/20 flex items-center justify-center">
                      <CheckCircle className="h-3.5 w-3.5 text-success" />
                    </div>
                  )}
                  {stepStatus === 'active' && (
                    <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center animate-pulse-glow">
                      <Loader2 className="h-3.5 w-3.5 text-primary animate-spin" />
                    </div>
                  )}
                  {stepStatus === 'pending' && (
                    <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center">
                      <Circle className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`
                    text-sm font-medium transition-colors
                    ${stepStatus === 'pending' ? 'text-muted-foreground' : 'text-foreground'}
                  `}>
                    {label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
