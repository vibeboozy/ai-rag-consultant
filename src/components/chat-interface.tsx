/**
 * ANCHOR: component_chat_interface
 * PURPOSE: Chat interface with message history and streaming responses
 * Dependencies: react, lucide-react, stores, types
 * CRITICAL:
 *   - Support streaming responses
 *   - Show document context indicators
 *   - Auto-scroll to new messages
 */

'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Bot, User, Trash2, Loader2, FileText, Layers } from 'lucide-react';
import { useChatStore, type Message } from '@/stores/chat-store';
import type { Document } from '@/stores/document-store';
import { ChunksModal } from './chunks-modal';
import type { VectorChunk } from '@/services/vector';

interface ChatInterfaceProps {
  documents: Document[];
  evaluations?: Record<string, { score: number; status: string }>;
}

export function ChatInterface({ documents, evaluations = {} }: ChatInterfaceProps) {
  const [input, setInput] = useState('');
  const { messages, addMessage, setIsStreaming, isStreaming } = useChatStore();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const [chunksModalOpen, setChunksModalOpen] = useState(false);
  const [selectedChunks, setSelectedChunks] = useState<VectorChunk[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState('');

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const completedDocs = documents.filter((d) => d.status === 'completed');

  useEffect(() => {
    if (completedDocs.length === 1 && !activeDocumentId) {
      setActiveDocumentId(completedDocs[0].id);
    }
  }, [completedDocs, activeDocumentId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input.trim(),
      timestamp: new Date(),
      documentIds: activeDocumentId ? [activeDocumentId] : undefined,
    };

    addMessage(userMessage);
    const messageContent = input.trim();
    setInput('');
    setIsStreaming(true);

    const assistantMessageId = crypto.randomUUID();
    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true,
    };
    addMessage(assistantMessage);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: messageContent,
          documentId: activeDocumentId,
        }),
      });

      if (!response.ok) {
        throw new Error('Chat request failed');
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }

      const decoder = new TextDecoder();
      let fullContent = '';
      let chunks: VectorChunk[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6);
          try {
            const event = JSON.parse(data);
            if (event.type === 'text') {
              fullContent += event.content;
              useChatStore.setState((state) => ({
                messages: state.messages.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, content: fullContent }
                    : msg
                ),
              }));
            } else if (event.type === 'chunks') {
              chunks = event.chunks || [];
            } else if (event.type === 'error') {
              fullContent += event.message;
            }
          } catch {
            // Ignore parse errors
          }
        }
      }

      useChatStore.setState((state) => ({
        messages: state.messages.map((msg) =>
          msg.id === assistantMessageId
            ? { ...msg, content: fullContent, isStreaming: false, chunks, question: messageContent }
            : msg
        ),
        isStreaming: false,
      }));
    } catch (error) {
      console.error('Chat error:', error);
      useChatStore.setState((state) => ({
        messages: state.messages.map((msg) =>
          msg.id === assistantMessageId
            ? { ...msg, content: 'Извините, при обработке вашего запроса произошла ошибка.', isStreaming: false }
            : msg
        ),
        isStreaming: false,
      }));
    }
  };

  const handleClear = () => {
    useChatStore.getState().clearMessages();
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-3">
          {completedDocs.length > 0 && (
            <select
              value={activeDocumentId || ''}
              onChange={(e) => setActiveDocumentId(e.target.value || null)}
              className="input py-1.5 px-3 text-sm h-auto min-w-[200px]"
            >
              <option value="">Все документы</option>
              {completedDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.filename}{doc.chunkingStrategy === 'FIXED_SIZE' && doc.chunkSize != null && doc.chunkOverlap != null ? ` [Фикс. ${doc.chunkSize}/${doc.chunkOverlap}]` : doc.chunkingStrategy === 'FIXED_SIZE' ? ' [Фикс. /]' : ' [ИИ Семантич.]'}{evaluations[doc.id] ? ` (${(evaluations[doc.id].score * 100).toFixed(0)}%)` : ''}
                </option>
              ))}
            </select>
          )}
        </div>
        {messages.length > 0 && (
          <button onClick={handleClear} className="btn btn-ghost text-sm h-8 px-2">
            <Trash2 className="h-4 w-4" />
            Очистить
          </button>
        )}
      </div>

      {completedDocs.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8 min-h-0">
          <div className="w-20 h-20 rounded-full bg-muted/50 flex items-center justify-center mb-6">
            <Bot className="h-10 w-10 opacity-50" />
          </div>
          <p className="text-lg font-medium mb-2 text-foreground/70">Пока нет документов</p>
          <p className="text-sm text-center max-w-xs">
            Загрузите и обработайте PDF-документы, чтобы начать общение с ИИ
          </p>
        </div>
      ) : messages.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8 min-h-0">
          <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center mb-6">
            <Bot className="h-10 w-10 text-primary" />
          </div>
          <p className="text-lg font-medium mb-2 text-foreground/70">Готов помочь</p>
          <p className="text-sm text-center max-w-xs">
            Спросите меня о ваших документах
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          {messages.map((message, index) => (
            <div
              key={message.id}
              className={`flex gap-3 animate-fade-in ${
                message.role === 'user' ? 'flex-row-reverse' : 'flex-row'
              }`}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className={`
                flex-shrink-0 w-9 h-9 rounded-xl flex items-center justify-center
                ${message.role === 'user'
                  ? 'bg-gradient-to-br from-primary to-primary/80'
                  : 'bg-gradient-to-br from-muted to-muted/80'
                }
              `}>
                {message.role === 'user' ? (
                  <User className="h-4 w-4 text-primary-foreground" />
                ) : (
                  <Bot className="h-4 w-4 text-foreground" />
                )}
              </div>
              <div className={`
                rounded-2xl px-4 py-3 max-w-[75%] leading-relaxed
                ${message.role === 'user'
                  ? 'bg-gradient-to-br from-primary to-primary/90 text-primary-foreground rounded-tr-sm'
                  : 'bg-muted rounded-tl-sm'
                }
              `}>
                <p className="whitespace-pre-wrap break-words overflow-hidden">{message.content}</p>
                {message.isStreaming && (
                  <span className="inline-block ml-1 animate-pulse">▊</span>
                )}
                {message.documentIds && message.documentIds.length > 0 && message.role === 'assistant' && (
                  <div className="mt-2 pt-2 border-t border-border/50">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <FileText className="h-3 w-3" />
                      <span>проверено документ(ов): {message.documentIds.length}</span>
                    </div>
                  </div>
                )}
                {message.chunks && message.chunks.length > 0 && message.role === 'assistant' && !message.isStreaming && (
                  <div className="mt-2 pt-2 border-t border-border/50">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChunks(message.chunks || []);
                        setSelectedQuestion(message.question || '');
                        setChunksModalOpen(true);
                      }}
                      className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors cursor-pointer"
                    >
                      <Layers className="h-3 w-3" />
                      <span>показать чанки ({message.chunks.length})</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-4 border-t border-border bg-card/50 flex-shrink-0">
        <div className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Спросите о ваших документах..."
            className="flex-1 input"
            disabled={isStreaming || completedDocs.length === 0}
          />
          <button
            type="submit"
            className="btn btn-primary px-4"
            disabled={isStreaming || !input.trim()}
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
        {completedDocs.length === 0 && (
          <p className="text-xs text-muted-foreground mt-2 text-center">
            Загрузите документы, чтобы начать общение
          </p>
        )}
      </form>

      <ChunksModal
        isOpen={chunksModalOpen}
        onClose={() => setChunksModalOpen(false)}
        chunks={selectedChunks}
        question={selectedQuestion}
      />
    </div>
  );
}