import type { ChatMessageDTO } from '@task-manager/shared';
import { apiFetch } from './http';

export function getChatHistoryApi(cursor?: string): Promise<{
  messages: ChatMessageDTO[];
  nextCursor: string | null;
}> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
  return apiFetch(`/api/chat${query}`);
}

export function sendChatMessageApi(payload: {
  type: 'TEXT' | 'CODE';
  content: string;
  codeLanguage?: string | null;
}): Promise<{ message: ChatMessageDTO }> {
  return apiFetch('/api/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadChatFileApi(
  file: File,
  caption?: string,
): Promise<{ message: ChatMessageDTO }> {
  const formData = new FormData();
  formData.append('file', file);
  if (caption) {
    formData.append('caption', caption);
  }
  return apiFetch('/api/chat/upload', {
    method: 'POST',
    body: formData,
  });
}
