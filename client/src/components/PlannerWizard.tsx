import { useState, type FormEvent } from 'react';
import { MAX_IDEA_LENGTH, MODULE_CHIPS } from '@task-manager/shared';
import { Sparkles, X } from 'lucide-react';
import { addModulesApi, generateProjectApi } from '../api/projectApi';
import { useProjectStore } from '../store/useProjectStore';
import {
  combineIdeaFields,
  EMPTY_GUIDE_FIELDS,
  ProjectIdeaEditor,
  type IdeaGuideFields,
} from './ProjectIdeaEditor';

interface PlannerWizardProps {
  mode: 'create' | 'add-modules';
  existingModules?: string[];
  onClose?: () => void;
}

export function PlannerWizard({
  mode,
  existingModules = [],
  onClose,
}: PlannerWizardProps) {
  const { setProject, fetchProject } = useProjectStore();

  const [title, setTitle] = useState('');
  const [idea, setIdea] = useState('');
  const [guide, setGuide] = useState<IdeaGuideFields>(EMPTY_GUIDE_FIELDS);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingSet = new Set(existingModules);

  function toggleChip(chip: string) {
    if (mode === 'add-modules' && existingSet.has(chip)) return;
    setSelected((prev) =>
      prev.includes(chip) ? prev.filter((c) => c !== chip) : [...prev, chip],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'create') {
      const combinedIdea = combineIdeaFields(guide, idea);
      if (!title.trim() || !combinedIdea.trim()) {
        setError('Please enter a project title and fill in the Project Idea or guide fields.');
        return;
      }
      if (combinedIdea.length > MAX_IDEA_LENGTH) {
        setError(
          `Your Project Idea exceeds the ${MAX_IDEA_LENGTH.toLocaleString()}-character limit.`,
        );
        return;
      }
      setSubmitting(true);
      try {
        const res = await generateProjectApi({
          title: title.trim(),
          idea: combinedIdea,
          modules: selected,
        });
        setProject(res.project);
        void fetchProject();
        onClose?.();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to generate plan.');
      } finally {
        setSubmitting(false);
      }
    } else {
      if (selected.length === 0) {
        setError('Select at least one new module to add.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await addModulesApi(selected);
        setProject(res.project);
        void fetchProject();
        onClose?.();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to add modules.');
      } finally {
        setSubmitting(false);
      }
    }
  }

  const content = (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            {mode === 'create'
              ? 'Smart Project Planner'
              : 'Add Modules to Project'}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {mode === 'create'
              ? 'Describe your project and pick modules. We will generate Frontend, Backend, and AI tracks automatically.'
              : 'New module steps will be appended safely without touching your existing progress.'}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {mode === 'create' && (
        <>
          <div>
            <label
              htmlFor="proj-title"
              className="block text-sm font-medium mb-1"
            >
              Project Title
            </label>
            <input
              id="proj-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Campus Study Buddy"
              maxLength={120}
              required
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <ProjectIdeaEditor
            idea={idea}
            onIdeaChange={setIdea}
            guide={guide}
            onGuideChange={setGuide}
          />
        </>
      )}

      <div>
        <span className="block text-sm font-medium mb-2">
          Modules / Features
        </span>
        <div className="flex flex-wrap gap-2">
          {MODULE_CHIPS.map((chip) => {
            const alreadyInProject =
              mode === 'add-modules' && existingSet.has(chip);
            const isSelected = selected.includes(chip) || alreadyInProject;

            return (
              <button
                key={chip}
                type="button"
                disabled={alreadyInProject}
                onClick={() => toggleChip(chip)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  alreadyInProject
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 cursor-default'
                    : isSelected
                      ? 'border-indigo-600 bg-indigo-600 text-white cursor-pointer'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-indigo-400 cursor-pointer'
                }`}
              >
                {chip}
                {alreadyInProject && ' ✓'}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-4 py-2 text-sm font-medium cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
          {submitting
            ? 'Generating...'
            : mode === 'create'
              ? 'Generate Project Plan'
              : 'Add Selected Modules'}
        </button>
      </div>
    </form>
  );

  if (mode === 'add-modules') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
      {content}
    </div>
  );
}
