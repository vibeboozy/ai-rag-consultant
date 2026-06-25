/**
 * ANCHOR: page_main
 * PURPOSE: Single-page application entry point - file upload, processing status, chat interface
 * Dependencies: react, components, stores
 * CRITICAL:
 *   - Must be client component for interactivity
 *   - Contains upload zone, processing indicators, and chat interface
 */

'use client';

import { useState, useEffect } from 'react';
import { UploadZone } from '@/components/upload-zone';
import { ChatInterface } from '@/components/chat-interface';
import { ProcessingStatus } from '@/components/processing-status';
import { EvaluationModal } from '@/components/evaluation-modal';
import { useDocumentStore } from '@/stores/document-store';
import { FileText, MessageSquare, CheckCircle, Loader2, XCircle, Clock, Layers, Brain, BarChart3, AlertTriangle, X } from 'lucide-react';

function getStatusIcon(status: string) {
  switch (status) {
    case 'completed':
      return <CheckCircle className="h-4 w-4 text-success" />;
    case 'failed':
      return <XCircle className="h-4 w-4 text-destructive" />;
    case 'pending':
    case 'parsing':
    case 'chunking':
    case 'embedding':
    case 'indexing':
      return <Loader2 className="h-4 w-4 text-primary animate-spin" />;
    default:
      return <Clock className="h-4 w-4 text-muted-foreground" />;
  }
}

function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    pending: 'Queued',
    parsing: 'Parsing',
    chunking: 'Chunking',
    embedding: 'Embedding',
    indexing: 'Indexing',
    completed: 'Ready',
    failed: 'Failed',
  };
  return labels[status] || status;
}

export default function HomePage() {
  const { documents } = useDocumentStore();
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocName, setSelectedDocName] = useState('');

  const [errorModalOpen, setErrorModalOpen] = useState(false);
  const [errorDocId, setErrorDocId] = useState<string | null>(null);
  const [errorDocName, setErrorDocName] = useState('');
  const [errorDocError, setErrorDocError] = useState<string>('');

  const [evaluations, setEvaluations] = useState<Record<string, { score: number; status: string }>>({});

  useEffect(() => {
    const fetchEvaluations = async () => {
      const evalData: Record<string, { score: number; status: string }> = {};
      for (const doc of documents) {
        if (doc.status === 'completed') {
          try {
            const response = await fetch(`/api/evaluate?documentId=${doc.id}`);
            const data = await response.json();
            if (data.data) {
              evalData[doc.id] = { score: data.data.score, status: data.data.status };
            }
          } catch {
            // Ignore errors
          }
        }
      }
      setEvaluations(evalData);
    };

    if (documents.length > 0) {
      fetchEvaluations();
    }
  }, [documents]);

  const openEvalModal = (docId: string, docName: string) => {
    setSelectedDocId(docId);
    setSelectedDocName(docName);
    setEvalModalOpen(true);
  };

  const openErrorModal = (docId: string, docName: string, error: string) => {
    setErrorDocId(docId);
    setErrorDocName(docName);
    setErrorDocError(error);
    setErrorModalOpen(true);
  };

  const completedCount = documents.filter((d) => d.status === 'completed').length;
  const processingCount = documents.filter(
    (d) => ['pending', 'parsing', 'chunking', 'embedding', 'indexing'].includes(d.status)
  ).length;

  return (
    <main className="h-screen overflow-y-auto">
      <div className="container py-3">
        <header className="mb-4 animate-fade-in">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center">
              <FileText className="h-5 w-5 text-primary-foreground" />
            </div>
            <h1 className="text-3xl font-bold tracking-tight">
              <span className="gradient-text">AI RAG Consultant</span>
            </h1>
          </div>
          <p className="text-muted-foreground ml-13">
            Upload PDF documents and chat with AI to get instant answers
          </p>
        </header>

        <div className="flex gap-4 lg:flex-row flex-col">
          <aside className="w-full lg:w-[420px] space-y-4 animate-slide-in-left">
            <div className="card">
              <div className="card-header flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <h2 className="font-semibold">Documents</h2>
                </div>
                <div className="flex items-center gap-2">
                  {processingCount > 0 && (
                    <span className="badge badge-primary">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      {processingCount}
                    </span>
                  )}
                  {completedCount > 0 && (
                    <span className="badge badge-success">
                      <CheckCircle className="h-3 w-3" />
                      {completedCount}
                    </span>
                  )}
                </div>
              </div>
              <div className="card-content space-y-4">
                <UploadZone />

                {documents.length > 0 && (
                  <div className="space-y-2 pt-4 border-t border-border">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                      Uploaded Documents
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center gap-3 p-2 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex-shrink-0">
                            {getStatusIcon(doc.status)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{doc.filename}</p>
                            <p className="text-xs text-muted-foreground">
                              {getStatusLabel(doc.status)}
                              {doc.progress > 0 && doc.progress < 100 && ` • ${doc.progress}%`}
                            </p>
                            {doc.status === 'completed' && (
                              <div className="flex items-center gap-1 mt-1 flex-wrap">
                                {doc.chunkingStrategy === 'FIXED_SIZE' ? (
                                  <>
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium">
                                      <Layers className="h-3 w-3" />
                                      Fixed
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                      {doc.chunkSize}/{doc.chunkOverlap}
                                    </span>
                                  </>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium">
                                    <Brain className="h-3 w-3" />
                                    AI Semantic
                                  </span>
                                )}
                                {evaluations[doc.id] && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium cursor-pointer hover:opacity-80 ${
                                      evaluations[doc.id].score >= 0.8
                                        ? 'bg-success/10 text-success'
                                        : evaluations[doc.id].score >= 0.6
                                        ? 'bg-primary/10 text-primary'
                                        : evaluations[doc.id].score >= 0.4
                                        ? 'bg-warning/10 text-warning'
                                        : 'bg-destructive/10 text-destructive'
                                    }`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEvalModal(doc.id, doc.filename);
                                    }}
                                  >
                                    <BarChart3 className="h-3 w-3" />
                                    {(evaluations[doc.id].score * 100).toFixed(0)}%
                                  </span>
                                )}
                                {doc.status === 'completed' && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEvalModal(doc.id, doc.filename);
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground text-[10px] font-medium hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                                  >
                                    <BarChart3 className="h-3 w-3" />
                                    Eval
                                  </button>
                                )}
                              </div>
                            )}
                            {doc.status === 'failed' && doc.error && (
                              <div className="flex items-center gap-1 mt-1">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openErrorModal(doc.id, doc.filename, doc.error || 'Unknown error');
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-destructive/10 text-destructive text-[10px] font-medium hover:bg-destructive/20 transition-colors cursor-pointer"
                                >
                                  <AlertTriangle className="h-3 w-3" />
                                  Error
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <ProcessingStatus documents={documents} />
          </aside>

          <section className="animate-slide-in-right w-full lg:flex-1 lg:sticky lg:top-3 lg:h-[calc(100vh-2rem-80px)] lg:self-start">
            <div className="card h-full min-h-[400px] lg:min-h-0 flex flex-col">
              <div className="card-header flex items-center gap-3 flex-shrink-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
                  <MessageSquare className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-semibold">Chat</h2>
              </div>
              <div className="card-content p-0 flex-1 min-h-0 overflow-hidden">
                <ChatInterface documents={documents} evaluations={evaluations} />
              </div>
            </div>
          </section>
        </div>
      </div>

      {selectedDocId && (
        <EvaluationModal
          isOpen={evalModalOpen}
          onClose={() => {
            setEvalModalOpen(false);
            const fetchEval = async () => {
              try {
                const response = await fetch(`/api/evaluate?documentId=${selectedDocId}`);
                const data = await response.json();
                if (data.data) {
                  setEvaluations(prev => ({
                    ...prev,
                    [selectedDocId]: { score: data.data.score, status: data.data.status }
                  }));
                }
              } catch { /* ignore */ }
            };
            fetchEval();
          }}
          documentId={selectedDocId}
          documentName={selectedDocName}
        />
      )}

      {errorDocId && errorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setErrorModalOpen(false)} />
          <div className="relative w-full max-w-md mx-4 bg-card rounded-xl border border-border shadow-xl overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-destructive/20 flex items-center justify-center">
                  <AlertTriangle className="h-5 w-5 text-destructive" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold">Processing Error</h2>
                  <p className="text-xs text-muted-foreground truncate max-w-[200px]">{errorDocName}</p>
                </div>
              </div>
              <button
                onClick={() => setErrorModalOpen(false)}
                className="p-2 rounded-lg hover:bg-muted/50 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4">
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg">
                <p className="text-sm text-destructive font-medium mb-1">Error Details</p>
                <p className="text-xs text-destructive/80 whitespace-pre-wrap">{errorDocError}</p>
              </div>
            </div>
            <div className="p-4 border-t border-border">
              <button onClick={() => setErrorModalOpen(false)} className="btn btn-secondary w-full">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
