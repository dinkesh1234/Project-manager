import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { StepDTO, TrackType } from '@task-manager/shared';
import {
  AlertTriangle,
  Bot,
  Download,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  createStepApi,
  exportProjectApi,
  importProjectApi,
  reorderStepsApi,
} from '../api/projectApi';
import { useAuthStore } from '../store/useAuthStore';
import { useProjectStore, type TaskFilter } from '../store/useProjectStore';
import { calculateFeatureProgress, calculateProgress } from '../utils/progress';
import { ActivityFeed } from './ActivityFeed';
import { DetectedFeaturesPanel } from './DetectedFeaturesPanel';
import { EditIdeaModal } from './EditIdeaModal';
import { PlannerWizard } from './PlannerWizard';
import { StepCard } from './StepCard';

interface ProjectBoardProps {
  onOpenAiPrompt?: (step?: StepDTO) => void;
}

const FILTERS: Array<{ id: TaskFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'MINE', label: 'Mine' },
  { id: 'DONE', label: 'Done' },
];

const TAB_LABELS: Record<TrackType, string> = {
  FRONTEND: 'Frontend',
  BACKEND: 'Backend',
  AI_FEATURES: 'AI',
};

export function ProjectBoard({ onOpenAiPrompt }: ProjectBoardProps) {
  const member = useAuthStore((s) => s.member);
  const {
    project,
    activities,
    filter,
    selectedFeature,
    loading,
    error,
    conflictMessage,
    setFilter,
    setSelectedFeature,
    setProject,
    fetchProject,
    prependActivity,
    clearConflict,
  } = useProjectStore();

  const [activeTrackType, setActiveTrackType] = useState<TrackType>('FRONTEND');
  const [showAddModules, setShowAddModules] = useState(false);
  const [showEditIdea, setShowEditIdea] = useState(false);
  const [ideaExpanded, setIdeaExpanded] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [addingTask, setAddingTask] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void fetchProject();
  }, [fetchProject]);

  if (loading && !project) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
        Loading project plan...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-4">
        <PlannerWizard mode="create" />
        {activities.length > 0 && <ActivityFeed activities={activities} />}
      </div>
    );
  }

  const progress = calculateProgress(project.tracks);
  const featureProgress = calculateFeatureProgress(
    project.tracks,
    project.detectedFeatures,
  );
  const activeTrack =
    project.tracks.find((t) => t.type === activeTrackType) ?? project.tracks[0];

  function matchesFilter(step: StepDTO): boolean {
    if (selectedFeature && !step.features.includes(selectedFeature)) return false;
    if (filter === 'MINE') return step.claimedById === member?.id;
    if (filter === 'DONE') return step.isCompleted;
    return true;
  }

  async function handleMoveStep(
    trackId: string,
    steps: StepDTO[],
    index: number,
    direction: 'up' | 'down',
  ) {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= steps.length) return;

    const reordered = [...steps];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved!);

    const nextProject = {
      ...project!,
      tracks: project!.tracks.map((t) =>
        t.id === trackId ? { ...t, steps: reordered } : t,
      ),
    };
    setProject(nextProject);

    try {
      await reorderStepsApi(
        trackId,
        reordered.map((s) => s.id),
      );
    } catch {
      void fetchProject();
    }
  }

  async function handleQuickAddTask(e: FormEvent) {
    e.preventDefault();
    if (!activeTrack || !newTaskTitle.trim() || addingTask) return;
    setAddingTask(true);
    try {
      const res = await createStepApi({
        trackId: activeTrack.id,
        title: newTaskTitle.trim(),
        ...(selectedFeature ? { features: [selectedFeature] } : {}),
      });
      useProjectStore.getState().applyStepUpdate(res.step);
      prependActivity(res.activity);
      setNewTaskTitle('');
    } catch (err) {
      useProjectStore.setState({
        error: err instanceof Error ? err.message : 'Failed to create task.',
      });
    } finally {
      setAddingTask(false);
    }
  }

  async function handleExportJson() {
    const res = await exportProjectApi();
    if (!res.project) return;
    const blob = new Blob([JSON.stringify(res.project, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${res.project.title.toLowerCase().replace(/\s+/g, '-')}-plan.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await importProjectApi(parsed);
      setProject(res.project);
      void fetchProject();
    } catch (err) {
      useProjectStore.setState({
        error: err instanceof Error ? err.message : 'Invalid project JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  }

  const filteredSteps = activeTrack ? activeTrack.steps.filter(matchesFilter) : [];
  const activeTrackProgress = activeTrack ? progress.tracks[activeTrack.id] : undefined;

  return (
    <div className="space-y-6">
      {conflictMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {conflictMessage}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void fetchProject()}
              className="inline-flex items-center gap-1 rounded-md bg-amber-600 text-white px-3 py-1 text-xs font-medium cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload
            </button>
            <button
              type="button"
              onClick={clearConflict}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Project Overview Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-[220px]">
            <h2 className="text-xl font-bold tracking-tight">{project.title}</h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 whitespace-pre-line">
              {project.idea.length > 260 && !ideaExpanded
                ? `${project.idea.slice(0, 260)}...`
                : project.idea}
            </p>
            <div className="mt-2 flex items-center gap-3">
              {project.idea.length > 260 && (
                <button
                  type="button"
                  onClick={() => setIdeaExpanded((prev) => !prev)}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  {ideaExpanded ? 'Show less' : 'Read full idea'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowEditIdea(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 cursor-pointer"
              >
                <Edit3 className="h-3 w-3" />
                Edit Idea
              </button>
            </div>
            {project.modules.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {project.modules.map((mod) => (
                  <span
                    key={mod}
                    className="rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-xs font-medium"
                  >
                    {mod}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenAiPrompt && (
              <button
                type="button"
                onClick={() => onOpenAiPrompt()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                <Bot className="h-3.5 w-3.5" />
                AI Prompt
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAddModules(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Module
            </button>

            <button
              type="button"
              onClick={() => setShowActivity((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <History className="h-3.5 w-3.5" />
              Activity
            </button>

            <button
              type="button"
              onClick={() => void handleExportJson()}
              title="Export project JSON"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export
            </button>

            {member?.role === 'OWNER' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Import project JSON"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-medium mb-1.5">
            <span>
              Overall Progress ({progress.completedSubSteps}/{progress.totalSubSteps}{' '}
              sub-steps)
            </span>
            <span>{progress.overallPercent}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progress.overallPercent}%` }}
            />
          </div>
        </div>
      </div>

      {showActivity && <ActivityFeed activities={activities} />}

      {/* Detected Features Editor */}
      <DetectedFeaturesPanel project={project} />

      {/* Feature Filter Bar */}
      {featureProgress.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedFeature(null)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              selectedFeature === null
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            All features
          </button>
          {featureProgress.map((fp) => {
            const active = selectedFeature === fp.name;
            return (
              <button
                key={fp.name}
                type="button"
                onClick={() => setSelectedFeature(active ? null : fp.name)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{fp.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {fp.percent}%
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Track Tabs (Frontend | Backend | AI) + Simplified Filters (All | Mine | Done) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div role="tablist" aria-label="Project tracks" className="flex flex-wrap gap-2">
            {project.tracks.map((track) => {
              const trackProg = progress.tracks[track.id];
              const isSelected = track.id === activeTrack?.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTrackType(track.type)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{TAB_LABELS[track.type] ?? track.title}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {trackProg?.percent ?? 0}%
                  </span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Track Progress Bar */}
        {activeTrack && (
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${activeTrackProgress?.percent ?? 0}%` }}
            />
          </div>
        )}

        {/* Single "+ Add task" input at top of active tab (press Enter) */}
        {activeTrack && (
          <form onSubmit={handleQuickAddTask}>
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              disabled={addingTask}
              placeholder={`+ Add task to ${TAB_LABELS[activeTrack.type] ?? activeTrack.title} (press Enter)...`}
              aria-label={`Add task to ${TAB_LABELS[activeTrack.type] ?? activeTrack.title}`}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </form>
        )}

        {/* Task Rows for Selected Track */}
        {activeTrack && (
          <div className="space-y-2.5">
            {filteredSteps.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
                No tasks here yet. Type above and press Enter to add one.
              </p>
            ) : (
              filteredSteps.map((step, idx) => (
                <StepCard
                  key={step.id}
                  step={step}
                  availableFeatures={project.detectedFeatures}
                  canMoveUp={filter === 'ALL' && !selectedFeature && idx > 0}
                  canMoveDown={
                    filter === 'ALL' && !selectedFeature && idx < filteredSteps.length - 1
                  }
                  onMove={(dir) =>
                    void handleMoveStep(activeTrack.id, activeTrack.steps, idx, dir)
                  }
                  onAskAi={onOpenAiPrompt}
                />
              ))
            )}
          </div>
        )}
      </div>

      {showAddModules && (
        <PlannerWizard
          mode="add-modules"
          existingModules={project.modules}
          onClose={() => setShowAddModules(false)}
        />
      )}

      {showEditIdea && (
        <EditIdeaModal
          project={project}
          onClose={() => setShowEditIdea(false)}
        />
      )}
    </div>
  );
}
