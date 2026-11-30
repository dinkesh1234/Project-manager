import { useState, type FormEvent } from 'react';
import {
  PROJECT_TYPES,
  type ProjectDTO,
  type ProjectType,
} from '@task-manager/shared';
import { Check, Edit2, Plus, Sparkles, X } from 'lucide-react';
import { analyzeIdeaApi, updateProjectFeaturesApi } from '../api/projectApi';
import { useProjectStore } from '../store/useProjectStore';

const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  school: 'School / College',
  business: 'Business / CRM',
  travel: 'Travel & Booking',
  'e-commerce': 'E-Commerce / Shop',
  health: 'Health / Clinic',
  other: 'Other / General',
};

interface DetectedFeaturesPanelProps {
  project: ProjectDTO;
}

export function DetectedFeaturesPanel({ project }: DetectedFeaturesPanelProps) {
  const { setProject, setSelectedFeature, selectedFeature } = useProjectStore();

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customFeature, setCustomFeature] = useState('');
  const [renamingTarget, setRenamingTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleAnalyze(explicitType?: ProjectType) {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeIdeaApi({
        idea: project.idea,
        projectType: explicitType ?? project.projectType,
      });
      if (res.project) {
        setProject(res.project);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze idea.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function saveFeatures(
    nextFeatures: string[],
    nextType?: ProjectType,
    renameMap?: Record<string, string>,
  ) {
    setSaving(true);
    setError(null);
    try {
      const res = await updateProjectFeaturesApi({
        projectType: nextType ?? project.projectType,
        detectedFeatures: nextFeatures,
        renameMap,
      });
      setProject(res.project);
      if (selectedFeature && !nextFeatures.includes(selectedFeature)) {
        setSelectedFeature(renameMap?.[selectedFeature] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update features.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddCustom(e: FormEvent) {
    e.preventDefault();
    const clean = customFeature.trim();
    if (!clean || saving) return;
    if (project.detectedFeatures.includes(clean)) {
      setCustomFeature('');
      return;
    }
    setCustomFeature('');
    await saveFeatures([...project.detectedFeatures, clean]);
  }

  async function handleConfirmRename(oldName: string) {
    const clean = renameValue.trim();
    setRenamingTarget(null);
    if (!clean || clean === oldName) return;
    const nextFeatures = project.detectedFeatures.map((f) =>
      f === oldName ? clean : f,
    );
    await saveFeatures(nextFeatures, undefined, { [oldName]: clean });
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Detected Features
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click Analyze idea to scan your full project idea. Add, rename, or remove features without losing progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Project type"
            value={project.projectType}
            onChange={(e) => {
              const nextType = e.target.value as ProjectType;
              void saveFeatures(project.detectedFeatures, nextType);
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium"
          >
            {PROJECT_TYPES.map((t) => (
              <option key={t} value={t}>
                {PROJECT_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={analyzing}
            onClick={() => void handleAnalyze()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {analyzing ? 'Analyzing...' : 'Analyze idea'}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {project.detectedFeatures.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
          No features yet. Paste your idea and click &ldquo;Analyze idea&rdquo; to find features, or add one below.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {project.detectedFeatures.map((feat) =>
            renamingTarget === feat ? (
              <div
                key={feat}
                className="inline-flex items-center gap-1 rounded-full border border-indigo-400 bg-white dark:bg-slate-950 px-2.5 py-1"
              >
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleConfirmRename(feat);
                    } else if (e.key === 'Escape') {
                      setRenamingTarget(null);
                    }
                  }}
                  autoFocus
                  className="w-28 text-xs bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleConfirmRename(feat)}
                  aria-label="Save feature name"
                  className="text-emerald-600 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span
                key={feat}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-1 text-xs font-medium"
              >
                <span>{feat}</span>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingTarget(feat);
                    setRenameValue(feat);
                  }}
                  aria-label={`Rename ${feat}`}
                  className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                >
                  <Edit2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void saveFeatures(
                      project.detectedFeatures.filter((f) => f !== feat),
                    )
                  }
                  aria-label={`Remove ${feat}`}
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ),
          )}
        </div>
      )}

      <form onSubmit={handleAddCustom} className="flex gap-2">
        <input
          type="text"
          value={customFeature}
          onChange={(e) => setCustomFeature(e.target.value)}
          placeholder="Add a custom feature (e.g. Library, Hostel)..."
          maxLength={60}
          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={saving || !customFeature.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </form>
    </div>
  );
}
