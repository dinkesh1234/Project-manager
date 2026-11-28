import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { IDEA_WARN_LENGTH, MAX_IDEA_LENGTH } from '@task-manager/shared';
import { FileUp, AlertCircle } from 'lucide-react';

export interface IdeaGuideFields {
  whatIsIt: string;
  whoIsItFor: string;
  mainFeatures: string;
  platforms: 'Website' | 'Android' | 'Both' | '';
  extraNotes: string;
}

export const EMPTY_GUIDE_FIELDS: IdeaGuideFields = {
  whatIsIt: '',
  whoIsItFor: '',
  mainFeatures: '',
  platforms: '',
  extraNotes: '',
};

/**
 * Combines optional guide fields and the main Project Idea textarea into one clean text block.
 */
export function combineIdeaFields(
  guide: IdeaGuideFields,
  mainIdea: string,
): string {
  const sections: string[] = [];

  if (guide.whatIsIt.trim()) {
    sections.push(`What is it: ${guide.whatIsIt.trim()}`);
  }
  if (guide.whoIsItFor.trim()) {
    sections.push(`Who is it for: ${guide.whoIsItFor.trim()}`);
  }
  if (guide.mainFeatures.trim()) {
    sections.push(`Main features:\n${guide.mainFeatures.trim()}`);
  }
  if (guide.platforms) {
    sections.push(`Platforms: ${guide.platforms}`);
  }
  if (guide.extraNotes.trim()) {
    sections.push(`Extra notes:\n${guide.extraNotes.trim()}`);
  }
  if (mainIdea.trim()) {
    sections.push(
      sections.length > 0
        ? `Detailed Project Idea:\n${mainIdea.trim()}`
        : mainIdea.trim(),
    );
  }

  return sections.join('\n\n');
}

interface ProjectIdeaEditorProps {
  idea: string;
  onIdeaChange: (val: string) => void;
  guide: IdeaGuideFields;
  onGuideChange: (next: IdeaGuideFields) => void;
  showGuide?: boolean;
}

export function ProjectIdeaEditor({
  idea,
  onIdeaChange,
  guide,
  onGuideChange,
  showGuide = true,
}: ProjectIdeaEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [guideOpen, setGuideOpen] = useState(showGuide);
  const [fileError, setFileError] = useState<string | null>(null);
  const [debouncedLength, setDebouncedLength] = useState(() =>
    combineIdeaFields(guide, idea).length,
  );

  // Debounce character count and auto-resize so pasting/typing 100,000+ chars stays smooth
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLength(combineIdeaFields(guide, idea).length);
      const el = textareaRef.current;
      if (el && idea.length <= 50_000) {
        el.style.height = 'auto';
        el.style.height = `${Math.min(Math.max(el.scrollHeight, 240), 600)}px`;
      }
    }, 150);

    return () => window.clearTimeout(timer);
  }, [idea, guide]);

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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
        >
          {guideOpen ? 'Hide optional guide fields' : 'Show optional guide fields'}
        </button>

        <div>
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

      {guideOpen && (
        <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
          <div>
            <label htmlFor="guide-what" className="block text-xs font-medium mb-1">
              What is it? <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="guide-what"
              type="text"
              value={guide.whatIsIt}
              onChange={(e) => onGuideChange({ ...guide, whatIsIt: e.target.value })}
              placeholder="e.g. A campus textbook swap app"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="guide-who" className="block text-xs font-medium mb-1">
              Who is it for? <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="guide-who"
              type="text"
              value={guide.whoIsItFor}
              onChange={(e) => onGuideChange({ ...guide, whoIsItFor: e.target.value })}
              placeholder="e.g. University students"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="guide-features" className="block text-xs font-medium mb-1">
              Main features <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="guide-features"
              type="text"
              value={guide.mainFeatures}
              onChange={(e) => onGuideChange({ ...guide, mainFeatures: e.target.value })}
              placeholder="e.g. Login, search listings, in-app chat, file upload"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium mb-1">
              Platforms <span className="text-slate-400">(optional)</span>
            </span>
            <div className="flex gap-1.5">
              {(['Website', 'Android', 'Both'] as const).map((plat) => (
                <button
                  key={plat}
                  type="button"
                  onClick={() =>
                    onGuideChange({
                      ...guide,
                      platforms: guide.platforms === plat ? '' : plat,
                    })
                  }
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium border cursor-pointer ${
                    guide.platforms === plat
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {plat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="guide-notes" className="block text-xs font-medium mb-1">
              Extra notes <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="guide-notes"
              type="text"
              value={guide.extraNotes}
              onChange={(e) => onGuideChange({ ...guide, extraNotes: e.target.value })}
              placeholder="e.g. Must work offline or support dark mode"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="proj-idea" className="block text-sm font-medium">
            Project Idea
          </label>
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
        </div>

        <textarea
          ref={textareaRef}
          id="proj-idea"
          rows={10}
          value={idea}
          onChange={(e) => onIdeaChange(e.target.value)}
          placeholder="Paste your full project idea, blueprint, or notes here (or use the guide fields above)..."
          className="w-full min-h-[240px] max-h-[600px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
        />

        {isNearLimit && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            You are getting close to the {MAX_IDEA_LENGTH.toLocaleString()}-character limit.
          </p>
        )}
        {isOverLimit && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            Your project idea is {(debouncedLength - MAX_IDEA_LENGTH).toLocaleString()} characters
            over the {MAX_IDEA_LENGTH.toLocaleString()}-character limit.
          </p>
        )}
      </div>
    </div>
  );
}
