import { useMemo, useState } from 'react';
import type { ProjectDTO, StepDTO } from '@task-manager/shared';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  X,
} from 'lucide-react';
import {
  buildMasterPrompt,
  PROMPT_GOALS,
  type PromptGoal,
  type PromptSizeMode,
} from '../utils/promptGenerator';

interface AiPromptModalProps {
  project: ProjectDTO;
  initialStep?: StepDTO;
  initialGoal?: PromptGoal;
  initialErrorText?: string;
  onClose: () => void;
}

export function AiPromptModal({
  project,
  initialStep,
  initialGoal,
  initialErrorText,
  onClose,
}: AiPromptModalProps) {
  const allSteps = useMemo(
    () => project.tracks.flatMap((t) => t.steps),
    [project.tracks],
  );

  const defaultMode: PromptSizeMode = initialStep
    ? 'task'
    : project.idea.length > 4000
      ? 'compact'
      : 'full';

  const [mode, setMode] = useState<PromptSizeMode>(defaultMode);
  const [goal, setGoal] = useState<PromptGoal>(initialGoal ?? 'Write code');
  const [selectedFeature, setSelectedFeature] = useState<string>(
    project.detectedFeatures[0] ?? '',
  );
  const [selectedStepId, setSelectedStepId] = useState<string>(
    initialStep?.id ?? allSteps[0]?.id ?? '',
  );
  const [errorText, setErrorText] = useState<string>(initialErrorText ?? '');
  const [copied, setCopied] = useState(false);

  const selectedStep = allSteps.find((s) => s.id === selectedStepId);
  const promptText = useMemo(
    () =>
      buildMasterPrompt(project, {
        mode,
        goal,
        selectedFeature,
        selectedStep,
        errorText,
      }),
    [project, mode, goal, selectedFeature, selectedStep, errorText],
  );

  const charCount = promptText.length;
  const approxKb = Math.max(0.1, new Blob([promptText]).size / 1024).toFixed(1);

  const hasProjectInfo = Boolean(project.title.trim() && project.idea.trim());
  const hasFeatureChosen =
    mode !== 'feature' || Boolean(selectedFeature.trim());
  const hasGoalReady =
    goal !== 'Fix an error' || Boolean(errorText.trim());

  async function handleCopy() {
    await navigator.clipboard.writeText(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadTxt() {
    const blob = new Blob([promptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '-')}-${mode}-prompt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
    >
      <div className="max-w-2xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4 my-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="ai-prompt-title"
              className="text-lg font-bold flex items-center gap-2"
            >
              <Bot className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Prompt Maker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Prepares a complete prompt to copy or download for ChatGPT, Claude, or Antigravity.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                { id: 'full', label: 'Full' },
                { id: 'compact', label: 'Compact' },
                { id: 'feature', label: 'Feature' },
                { id: 'task', label: 'Task only' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={item.id === 'task' && allSteps.length === 0}
                onClick={() => setMode(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                  mode === item.id
                    ? 'bg-white dark:bg-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mode === 'feature' && (
            <select
              value={selectedFeature}
              onChange={(e) => setSelectedFeature(e.target.value)}
              aria-label="Select feature"
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              {project.detectedFeatures.length === 0 ? (
                <option value="">No features detected yet</option>
              ) : (
                project.detectedFeatures.map((feat) => (
                  <option key={feat} value={feat}>
                    {feat}
                  </option>
                ))
              )}
            </select>
          )}

          {mode === 'task' && allSteps.length > 0 && (
            <select
              value={selectedStepId}
              onChange={(e) => setSelectedStepId(e.target.value)}
              aria-label="Select task"
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              {project.tracks.map((track) => (
                <optgroup key={track.id} label={track.title}>
                  {track.steps.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          )}
        </div>

        {/* Goal Selector */}
        <div>
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Goal
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGoal(g)}
                className={`rounded-full px-3 py-1 text-xs font-medium border cursor-pointer transition-colors ${
                  goal === g
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Error paste box when "Fix an error" is selected */}
        {goal === 'Fix an error' && (
          <div>
            <label htmlFor="prompt-error-box" className="block text-xs font-medium mb-1">
              Paste the error message or issue
            </label>
            <textarea
              id="prompt-error-box"
              rows={3}
              value={errorText}
              onChange={(e) => setErrorText(e.target.value)}
              placeholder="Paste the exact error message or describe what went wrong..."
              className="w-full rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/30 dark:bg-rose-950/20 px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}

        {/* Quick Pre-Copy Checklist */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2 text-xs">
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {hasProjectInfo ? 'Project info included' : 'Missing project info'}
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              hasFeatureChosen
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {hasFeatureChosen ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {hasFeatureChosen ? 'Feature chosen' : 'No feature selected (Analyze idea first)'}
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              hasGoalReady
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {hasGoalReady ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            {hasGoalReady ? `Goal: ${goal}` : 'Paste error text above'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
            Some AI tools have input limits. If paste fails, use Compact or Download .txt.
          </span>
          <span className="font-mono">
            {charCount.toLocaleString()} chars (~{approxKb} KB)
          </span>
        </div>

        <textarea
          readOnly
          rows={10}
          value={promptText}
          aria-label="Generated AI Prompt"
          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs font-mono leading-relaxed focus:outline-none"
        />

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2 text-sm font-medium cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Download as .txt
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-medium cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copy Master Prompt
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
