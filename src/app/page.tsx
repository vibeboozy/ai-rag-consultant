/**
 * ANCHOR: page_main
 * PURPOSE: Single-page application entry point - file upload, processing status, chat interface
 * Dependencies: react, components, stores
 * CRITICAL:
 *   - Must be client component for interactivity
 *   - Contains upload zone, processing indicators, and chat interface
 */

'use client';

import { UploadZone } from '@/components/upload-zone';
import { ChatInterface } from '@/components/chat-interface';
import { ProcessingStatus } from '@/components/processing-status';
import { useDocumentStore } from '@/stores/document-store';
import { FileText, MessageSquare, CheckCircle, Loader2, XCircle, Clock, Layers, Brain } from 'lucide-react';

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
                              <div className="flex items-center gap-1 mt-1">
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
                <ChatInterface documents={documents} />
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
