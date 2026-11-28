import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import hljs from 'highlight.js';
import 'highlight.js/styles/github-dark.css';
import {
  Check,
  Code2,
  Copy,
  FileText,
  MessageSquare,
  Paperclip,
  Send,
} from 'lucide-react';
import { sendChatMessageApi, uploadChatFileApi } from '../api/chatApi';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import { getSocket } from '../utils/socket';

const CODE_LANGUAGES = [
  'typescript',
  'javascript',
  'python',
  'sql',
  'html',
  'css',
  'json',
  'bash',
] as const;

const MAX_SIZE_BYTES = 10 * 1024 * 1024;
const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

function CodeBlock({ code, language }: { code: string; language: string | null }) {
  const [copied, setCopied] = useState(false);

  const lang = language && hljs.getLanguage(language) ? language : 'plaintext';
  const highlighted =
    lang === 'plaintext'
      ? hljs.highlightAuto(code).value
      : hljs.highlight(code, { language: lang }).value;

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="mt-1.5 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px] text-slate-400">
        <span className="uppercase font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="p-3 text-xs overflow-x-auto">
        <code dangerouslySetInnerHTML={{ __html: highlighted }} />
      </pre>
    </div>
  );
}

export function ChatPanel() {
  const member = useAuthStore((s) => s.member);
  const {
    messages,
    nextCursor,
    loading,
    loadingMore,
    error,
    typingMembers,
    fetchMessages,
    loadOlderMessages,
    appendMessage,
  } = useChatStore();

  const [mode, setMode] = useState<'TEXT' | 'CODE'>('TEXT');
  const [language, setLanguage] = useState<string>('typescript');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    void fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  function emitTyping(isTyping: boolean) {
    const sock = getSocket();
    if (sock?.connected) {
      sock.emit('typing', { isTyping });
    }
  }

  function handleContentChange(val: string) {
    setContent(val);
    emitTyping(true);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, 1500);
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!content.trim() || sending) return;
    setLocalError(null);
    setSending(true);
    emitTyping(false);

    try {
      const res = await sendChatMessageApi({
        type: mode,
        content: content.trim(),
        codeLanguage: mode === 'CODE' ? language : null,
      });
      appendMessage(res.message);
      setContent('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError(null);

    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('File exceeds the 10 MB limit.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const res = await uploadChatFileApi(file);
      appendMessage(res.message);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  const typingNames = Object.entries(typingMembers)
    .filter(([id]) => id !== member?.id)
    .map(([, name]) => name);

  return (
    <div className="flex flex-col h-[580px] lg:h-[calc(100vh-8rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-indigo-500" />
          Team Chat
        </h2>
        <button
          type="button"
          onClick={() => setMode((m) => (m === 'TEXT' ? 'CODE' : 'TEXT'))}
          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium border cursor-pointer ${
            mode === 'CODE'
              ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          {mode === 'CODE' ? 'Code Mode' : 'Code'}
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {nextCursor && (
          <div className="text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadOlderMessages()}
              className="rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load older messages'}
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-xs text-slate-500 text-center py-6">Loading messages...</p>
        ) : messages.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No messages yet. Say hello or share a code snippet!
          </p>
        ) : (
          messages.map((msg) => {
            const isMine = msg.memberId === member?.id;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 mb-0.5 text-[11px] text-slate-500">
                  <span className="font-medium">{msg.senderName}</span>
                  <span>
                    {new Date(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                {msg.type === 'CODE' ? (
                  <div className="w-full max-w-[92%]">
                    <CodeBlock code={msg.content} language={msg.codeLanguage} />
                  </div>
                ) : msg.type === 'FILE' && msg.attachments.length > 0 ? (
                  <div className="max-w-[85%] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-2.5 space-y-2">
                    {msg.attachments.map((att) => {
                      const fileUrl = att.url.startsWith('http')
                        ? att.url
                        : `${API_BASE}${att.url}`;
                      const isImage = att.mimeType.startsWith('image/');
                      return (
                        <div key={att.id}>
                          {isImage && (
                            <a href={fileUrl} target="_blank" rel="noreferrer">
                              <img
                                src={fileUrl}
                                alt={att.fileName}
                                className="max-h-48 rounded-lg object-cover mb-1.5"
                              />
                            </a>
                          )}
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            {att.fileName} ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                          </a>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${
                      isMine
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.content}
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Typing & Errors */}
      <div className="px-4 min-h-5">
        {typingNames.length > 0 && (
          <p className="text-[11px] text-slate-500 italic">
            {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing...
          </p>
        )}
        {(localError || error) && (
          <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 py-1">
            {localError || error}
          </p>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2"
      >
        {mode === 'CODE' && (
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="code-lang" className="text-xs text-slate-500">
              Language:
            </label>
            <select
              id="code-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Attach file (max 10 MB)"
            aria-label="Attach file"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-50"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          {mode === 'CODE' ? (
            <textarea
              rows={3}
              value={content}
              onChange={(e) => handleContentChange(e.target.value)}
              placeholder="Paste code snippet..."
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          ) : (
            <input
              type="text"
              value={content}
              onChange={(e) => handleContentChange(e.target.value)}
              placeholder={uploading ? 'Uploading file...' : 'Write a message...'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          )}

          <button
            type="submit"
            disabled={sending || !content.trim()}
            aria-label="Send message"
            className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
