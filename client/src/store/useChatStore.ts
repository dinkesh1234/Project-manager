import { create } from 'zustand';
import type { ChatMessageDTO, TypingPayload } from '@task-manager/shared';
import { getChatHistoryApi } from '../api/chatApi';

interface ChatState {
  messages: ChatMessageDTO[];
  nextCursor: string | null;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  typingMembers: Record<string, string>;
  fetchMessages: () => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  appendMessage: (msg: ChatMessageDTO) => void;
  setTyping: (payload: TypingPayload) => void;
  clearChat: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  nextCursor: null,
  loading: false,
  loadingMore: false,
  error: null,
  typingMembers: {},

  fetchMessages: async () => {
    set({ loading: true, error: null });
    try {
      const res = await getChatHistoryApi();
      set({ messages: res.messages, nextCursor: res.nextCursor });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load chat history.',
      });
    } finally {
      set({ loading: false });
    }
  },

  loadOlderMessages: async () => {
    const cursor = get().nextCursor;
    if (!cursor || get().loadingMore) return;
    set({ loadingMore: true });
    try {
      const res = await getChatHistoryApi(cursor);
      set((state) => {
        const existingIds = new Set(state.messages.map((m) => m.id));
        const older = res.messages.filter((m) => !existingIds.has(m.id));
        return {
          messages: [...older, ...state.messages],
          nextCursor: res.nextCursor,
        };
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load older messages.',
      });
    } finally {
      set({ loadingMore: false });
    }
  },

  appendMessage: (msg) => {
    set((state) => ({
      messages: state.messages.some((m) => m.id === msg.id)
        ? state.messages
        : [...state.messages, msg],
    }));
  },

  setTyping: (payload) => {
    set((state) => {
      const next = { ...state.typingMembers };
      if (payload.isTyping) {
        next[payload.memberId] = payload.memberName;
      } else {
        delete next[payload.memberId];
      }
      return { typingMembers: next };
    });
  },

  clearChat: () => set({ messages: [], nextCursor: null, typingMembers: {}, error: null }),
}));
