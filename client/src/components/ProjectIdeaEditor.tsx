import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { IDEA_WARN_LENGTH, MAX_IDEA_LENGTH } from '@task-manager/shared';
import { FileUp, AlertCircle } from 'lucide-react';

interface ProjectIdeaEditorProps {
  idea: string;
  onIdeaChange: (val: string) => void;
}

export function ProjectIdeaEditor({
  idea,
  onIdeaChange,
}: ProjectIdeaEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [debouncedLength, setDebouncedLength] = useState(() => idea.trim().length);

  // Debounce character count and auto-resize so pasting/typing 100,000+ chars stays smooth
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLength(idea.trim().length);
      const el = textareaRef.current;
      if (el && idea.length <= 50_000) {
        el.style.height = 'auto';
        el.style.height = `${Math.min(Math.max(el.scrollHeight, 240), 600)}px`;
      }
    }, 150);

    return () => window.clearTimeout(timer);
  }, [idea]);

  const isNearLimit =
    debouncedLength > IDEA_WARN_LENGTH && debouncedLength <= MAX_IDEA_LENGTH;
  const isOverLimit = debouncedLength > MAX_IDEA_LENGTH;

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.txt') && !lower.endsWith('.md')) {
      setFileError('Please choose a .txt or .md file.');
      e.target.value = '';
      return;
    }

    try {
      const text = await file.text();
      onIdeaChange(idea.trim() ? `${idea.trim()}\n\n${text}` : text);
    } catch {
      setFileError('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="proj-idea" className="block text-sm font-medium">
          Project Idea
        </label>

        <div className="flex items-center gap-3">
          <span
            className={`text-xs font-mono ${
              isOverLimit
                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                : isNearLimit
                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {debouncedLength.toLocaleString()} characters
          </span>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,text/plain,text/markdown"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FileUp className="h-3.5 w-3.5 text-indigo-500" />
            Upload .txt or .md file
          </button>
        </div>
      </div>

      {fileError && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {fileError}
        </p>
      )}

      <textarea
        ref={textareaRef}
        id="proj-idea"
        rows={10}
        value={idea}
        onChange={(e) => onIdeaChange(e.target.value)}
        placeholder="Paste your full project idea, blueprint, or notes here..."
        className="w-full min-h-[240px] max-h-[600px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
      />

      {isNearLimit && (
        <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          You are getting close to the {MAX_IDEA_LENGTH.toLocaleString()}-character limit.
        </p>
      )}
      {isOverLimit && (
        <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          Your project idea is {(debouncedLength - MAX_IDEA_LENGTH).toLocaleString()} characters
          over the {MAX_IDEA_LENGTH.toLocaleString()}-character limit.
        </p>
      )}
    </div>
  );
}
