/**
 * ANCHOR: store_chat
 * PURPOSE: Zustand store for chat state - messages, conversations, streaming state
 * Dependencies: zustand, types
 * CRITICAL:
 *   - Handle streaming message updates
 *   - Maintain conversation history per document
 */

import { create } from 'zustand';
import type { VectorChunk } from '@/services/vector';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  documentIds?: string[];
  isStreaming?: boolean;
  chunks?: VectorChunk[];
  question?: string;
}

interface ChatState {
  messages: Message[];
  conversationId: string | null;
  isStreaming: boolean;
  streamedContent: string;

  addMessage: (message: Message) => void;
  updateStreamingMessage: (content: string) => void;
  completeStreamingMessage: (messageId: string) => void;
  clearMessages: () => void;
  setConversationId: (id: string | null) => void;
  setIsStreaming: (streaming: boolean) => void;
  resetStreamedContent: () => void;
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],
  conversationId: null,
  isStreaming: false,
  streamedContent: '',

  addMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
    })),

  updateStreamingMessage: (content) =>
    set({ streamedContent: content }),

  completeStreamingMessage: (messageId) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === messageId
          ? { ...msg, content: state.streamedContent, isStreaming: false }
          : msg
      ),
      streamedContent: '',
      isStreaming: false,
    })),

  clearMessages: () =>
    set({ messages: [], streamedContent: '', isStreaming: false }),

  setConversationId: (id) =>
    set({ conversationId: id }),

  setIsStreaming: (streaming) =>
    set({ isStreaming: streaming }),

  resetStreamedContent: () =>
    set({ streamedContent: '' }),
}));