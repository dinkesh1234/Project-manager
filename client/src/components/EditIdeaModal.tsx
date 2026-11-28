import { useState, type FormEvent } from 'react';
import { MAX_IDEA_LENGTH, type ProjectDTO } from '@task-manager/shared';
import { FileText, X } from 'lucide-react';
import { updateProjectIdeaApi } from '../api/projectApi';
import { useProjectStore } from '../store/useProjectStore';
import {
  combineIdeaFields,
  EMPTY_GUIDE_FIELDS,
  ProjectIdeaEditor,
  type IdeaGuideFields,
} from './ProjectIdeaEditor';

interface EditIdeaModalProps {
  project: ProjectDTO;
  onClose: () => void;
}

export function EditIdeaModal({ project, onClose }: EditIdeaModalProps) {
  const { setProject, fetchProject } = useProjectStore();

  const [title, setTitle] = useState(project.title);
  const [idea, setIdea] = useState(project.idea);
  const [guide, setGuide] = useState<IdeaGuideFields>(EMPTY_GUIDE_FIELDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const combined = combineIdeaFields(guide, idea);
    if (!title.trim() || !combined.trim()) {
      setError('Project title and idea cannot be empty.');
      return;
    }
    if (combined.length > MAX_IDEA_LENGTH) {
      setError(
        `Your Project Idea exceeds the ${MAX_IDEA_LENGTH.toLocaleString()}-character limit.`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await updateProjectIdeaApi({
        title: title.trim(),
        idea: combined,
      });
      setProject(res.project);
      void fetchProject();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save project idea.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-idea-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
    >
      <div className="max-w-2xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="edit-idea-title"
                className="text-lg font-bold flex items-center gap-2"
              >
                <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                Edit Project Idea
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Updating your idea will not delete or reset any existing tasks or progress.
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

          <div>
            <label htmlFor="edit-proj-title" className="block text-sm font-medium mb-1">
              Project Title
            </label>
            <input
              id="edit-proj-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
            showGuide={false}
          />

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-4 py-2 text-sm font-medium cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Project Idea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
