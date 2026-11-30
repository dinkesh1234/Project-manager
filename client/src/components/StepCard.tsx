import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FLOW_STAGE_IDS, type Priority, type StepDTO } from '@task-manager/shared';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bot,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import {
  createSubStepApi,
  deleteStepApi,
  deleteSubStepApi,
  updateStepApi,
} from '../api/projectApi';
import { ApiError } from '../api/http';
import { useAuthStore } from '../store/useAuthStore';
import { useProjectStore } from '../store/useProjectStore';
import { buildMasterPrompt } from '../utils/promptGenerator';

interface StepCardProps {
  step: StepDTO;
  availableFeatures?: string[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: 'up' | 'down') => void;
  onAskAi?: (step: StepDTO) => void;
}

const PRIORITY_STYLES: Record<Priority, string> = {
  LOW: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  MEDIUM: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  HIGH: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

export function StepCard({
  step,
  availableFeatures = [],
  canMoveUp,
  canMoveDown,
  onMove,
  onAskAi,
}: StepCardProps) {
  const member = useAuthStore((s) => s.member);
  const project = useProjectStore((s) => s.project);
  const {
    toggleStepOptimistic,
    toggleSubStepOptimistic,
    claimStepOptimistic,
    applyStepUpdate,
    removeStepFromState,
    prependActivity,
  } = useProjectStore();

  // Sub-steps are collapsed by default for a clean, uncluttered task list
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(step.title);
  const [priority, setPriority] = useState<Priority>(step.priority);
  const [dueDate, setDueDate] = useState(
    step.dueDate ? step.dueDate.slice(0, 10) : '',
  );
  const [notes, setNotes] = useState(step.notes ?? '');
  const [newSubTitle, setNewSubTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [stuckFormOpen, setStuckFormOpen] = useState(false);
  const [stuckNoteInput, setStuckNoteInput] = useState(step.stuckNote ?? '');
  const [copiedFix, setCopiedFix] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  if (!member) return null;

  const completedSubs = step.subSteps.filter((s) => s.isCompleted).length;
  const totalSubs = step.subSteps.length;
  const isClaimedByMe = step.claimedById === member.id;

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await updateStepApi(step.id, {
        title: title.trim(),
        priority,
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        notes: notes.trim() || null,
        version: step.version,
      });
      applyStepUpdate(res.step);
      setEditing(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useProjectStore.setState({ conflictMessage: err.message });
      } else {
        useProjectStore.setState({
          error: err instanceof Error ? err.message : 'Failed to save task.',
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStep() {
    setMenuOpen(false);
    try {
      const res = await deleteStepApi(step.id);
      removeStepFromState(res.trackId, res.deletedStepId);
      prependActivity(res.activity);
    } catch (err) {
      useProjectStore.setState({
        error: err instanceof Error ? err.message : 'Failed to delete task.',
      });
    }
  }

  async function handleAddSubStep(e: FormEvent) {
    e.preventDefault();
    if (!newSubTitle.trim()) return;
    try {
      const res = await createSubStepApi(step.id, newSubTitle.trim());
      applyStepUpdate(res.step);
      setNewSubTitle('');
    } catch (err) {
      useProjectStore.setState({
        error: err instanceof Error ? err.message : 'Failed to add sub-step.',
      });
    }
  }

  async function handleDeleteSubStep(subStepId: string) {
    try {
      const res = await deleteSubStepApi(subStepId);
      applyStepUpdate(res.step);
    } catch (err) {
      useProjectStore.setState({
        error: err instanceof Error ? err.message : 'Failed to delete sub-step.',
      });
    }
  }

  async function handleToggleFeatureTag(featureName: string) {
    const has = step.features.includes(featureName);
    const nextFeatures = has
      ? step.features.filter((f) => f !== featureName)
      : [...step.features, featureName];
    try {
      const res = await updateStepApi(step.id, {
        features: nextFeatures,
        version: step.version,
      });
      applyStepUpdate(res.step);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useProjectStore.setState({ conflictMessage: err.message });
      } else {
        useProjectStore.setState({
          error: err instanceof Error ? err.message : 'Failed to update task features.',
        });
      }
    }
  }

  async function handleChangeFlowStage(nextStage: string) {
    try {
      const res = await updateStepApi(step.id, {
        flowStage: nextStage || null,
        version: step.version,
      });
      applyStepUpdate(res.step);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useProjectStore.setState({ conflictMessage: err.message });
      } else {
        useProjectStore.setState({
          error: err instanceof Error ? err.message : 'Failed to update flow stage.',
        });
      }
    }
  }

  async function handleSaveStuck(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await updateStepApi(step.id, {
        isStuck: true,
        stuckNote: stuckNoteInput.trim() || null,
        version: step.version,
      });
      applyStepUpdate(res.step);
      if (res.activity) prependActivity(res.activity);
      setStuckFormOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useProjectStore.setState({ conflictMessage: err.message });
      } else {
        useProjectStore.setState({
          error: err instanceof Error ? err.message : 'Failed to mark task as stuck.',
        });
      }
    }
  }

  async function handleMarkSolved() {
    setMenuOpen(false);
    try {
      const res = await updateStepApi(step.id, {
        isStuck: false,
        stuckNote: null,
        version: step.version,
      });
      applyStepUpdate(res.step);
      if (res.activity) prependActivity(res.activity);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        useProjectStore.setState({ conflictMessage: err.message });
      } else {
        useProjectStore.setState({
          error: err instanceof Error ? err.message : 'Failed to mark task as solved.',
        });
      }
    }
  }

  async function handleCopyFixPrompt() {
    if (!project) return;
    const text = buildMasterPrompt(project, {
      mode: 'task',
      goal: 'Fix an error',
      selectedStep: step,
      errorText: step.stuckNote ?? `Stuck on task: ${step.title}`,
    });
    await navigator.clipboard.writeText(text);
    setCopiedFix(true);
    setTimeout(() => setCopiedFix(false), 1800);
  }

  return (
    <div
      className={`rounded-xl border transition-colors ${
        step.isStuck
          ? 'border-rose-300 dark:border-rose-900/70 bg-rose-50/30 dark:bg-rose-950/10'
          : step.isCompleted
            ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/10'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
      }`}
    >
      <div className="px-4 py-3.5">
        {editing ? (
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              aria-label="Task title"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                aria-label="Priority"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="LOW">Low priority</option>
                <option value="MEDIUM">Medium priority</option>
                <option value="HIGH">High priority</option>
              </select>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-label="Due date"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </div>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 text-white px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3">
            {/* Left: expand arrow + checkbox + title + tags */}
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Hide sub-steps' : 'Show sub-steps'}
                className="p-1 -ml-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                {expanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              <input
                type="checkbox"
                checked={step.isCompleted}
                onChange={(e) =>
                  void toggleStepOptimistic(
                    step,
                    e.target.checked,
                    member.id,
                    member.name,
                  )
                }
                aria-label={`Mark "${step.title}" complete`}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
              />

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="text-left flex-1 min-w-0 cursor-pointer"
              >
                <span
                  className={`text-sm font-medium block truncate ${
                    step.isCompleted
                      ? 'line-through text-slate-500 dark:text-slate-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {step.title}
                </span>
              </button>

              {totalSubs > 0 && (
                <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                  {completedSubs}/{totalSubs}
                </span>
              )}

              {step.isStuck && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-[11px] font-semibold shrink-0">
                  <AlertTriangle className="h-3 w-3" />
                  Stuck
                </span>
              )}

              {step.features.slice(0, 2).map((feat) => (
                <span
                  key={feat}
                  className="hidden sm:inline-block rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 px-2 py-0.5 text-[11px] font-medium shrink-0"
                >
                  {feat}
                </span>
              ))}

              {step.claimedByName && (
                <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-xs font-medium shrink-0">
                  {step.claimedByName}
                </span>
              )}
            </div>

            {/* Right: "I'll do this" / "Release" + More menu */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void claimStepOptimistic(
                    step.id,
                    isClaimedByMe ? 'unclaim' : 'claim',
                    member.id,
                    member.name,
                  )
                }
                className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                  isClaimedByMe
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isClaimedByMe ? 'Release' : "I'll do this"}
              </button>

              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="More options"
                  aria-expanded={menuOpen}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1.5 z-30 text-xs">
                    <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Priority</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${PRIORITY_STYLES[step.priority]}`}
                        >
                          {step.priority}
                        </span>
                      </div>
                      {step.dueDate && (
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                          <span className="text-slate-400">Due</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {new Date(step.dueDate).toLocaleDateString()}
                          </span>
                        </div>
                      )}
                      {step.notes && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 line-clamp-2">
                          {step.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setTitle(step.title);
                        setPriority(step.priority);
                        setDueDate(step.dueDate ? step.dueDate.slice(0, 10) : '');
                        setNotes(step.notes ?? '');
                        setEditing(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                      Edit details &amp; notes
                    </button>

                    {onAskAi && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onAskAi(step);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Bot className="h-3.5 w-3.5 text-indigo-500" />
                        Ask AI about this task
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => {
                        setMenuOpen(false);
                        onMove('up');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5 text-slate-400" />
                      Move up
                    </button>

                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => {
                        setMenuOpen(false);
                        onMove('down');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5 text-slate-400" />
                      Move down
                    </button>

                    {availableFeatures.length > 0 && (
                      <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-[11px] text-slate-400 mb-1">Feature tags</p>
                        <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
                          {availableFeatures.map((feat) => {
                            const active = step.features.includes(feat);
                            return (
                              <button
                                key={feat}
                                type="button"
                                onClick={() => void handleToggleFeatureTag(feat)}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium border cursor-pointer ${
                                  active
                                    ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                }`}
                              >
                                {feat}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Flow stage
                      </label>
                      <select
                        value={step.flowStage ?? ''}
                        onChange={(e) => void handleChangeFlowStage(e.target.value)}
                        aria-label="Flow stage"
                        className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      >
                        <option value="">Auto</option>
                        {FLOW_STAGE_IDS.map((stage) => (
                          <option key={stage} value={stage}>
                            {stage}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                    {step.isStuck ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleMarkSolved()}
                          className="w-full flex items-center gap-2 px-3 py-2 text-left text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Mark as solved
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyFixPrompt()}
                          className="w-full flex items-center gap-2 px-3 py-2 text-left text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedFix ? 'Copied fix prompt!' : 'Copy fix prompt'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setStuckNoteInput(step.stuckNote ?? '');
                          setStuckFormOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Mark as stuck
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteStep()}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete task
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Stuck note banner / quick form */}
        {step.isStuck && !stuckFormOpen && !editing && (
          <div className="mt-2.5 pl-7 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20 px-3 py-2 text-xs">
            <span className="text-rose-800 dark:text-rose-200">
              <strong className="font-semibold">Stuck:</strong>{' '}
              {step.stuckNote || 'Needs help'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyFixPrompt()}
                className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-2 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                {copiedFix ? 'Copied!' : 'Copy fix prompt'}
              </button>
              <button
                type="button"
                onClick={() => void handleMarkSolved()}
                className="rounded-md bg-emerald-600 text-white px-2 py-1 text-[11px] font-medium cursor-pointer"
              >
                Mark as solved
              </button>
            </div>
          </div>
        )}

        {stuckFormOpen && (
          <form onSubmit={handleSaveStuck} className="mt-2.5 pl-7 flex flex-wrap gap-2">
            <input
              type="text"
              value={stuckNoteInput}
              onChange={(e) => setStuckNoteInput(e.target.value)}
              placeholder="Short note on what is stuck (optional)..."
              maxLength={500}
              autoFocus
              className="flex-1 min-w-[200px] rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              Save stuck
            </button>
            <button
              type="button"
              onClick={() => setStuckFormOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Expanded sub-steps & completion stamp */}
        {expanded && !editing && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 pl-7 space-y-2">
            {step.isCompleted && step.completedByName && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Completed by {step.completedByName}
                {step.completedAt &&
                  ` • ${new Date(step.completedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`}
              </p>
            )}

            {step.subSteps.length === 0 ? (
              <p className="text-xs text-slate-400">No sub-steps yet.</p>
            ) : (
              <div className="space-y-1">
                {step.subSteps.map((sub) => (
                  <div
                    key={sub.id}
                    className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sub.isCompleted}
                        onChange={(e) =>
                          void toggleSubStepOptimistic(
                            step.id,
                            sub.id,
                            e.target.checked,
                            member.id,
                            member.name,
                          )
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                      />
                      <span
                        className={`text-xs sm:text-sm truncate ${
                          sub.isCompleted
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {sub.title}
                      </span>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      {sub.isCompleted && sub.completedByName && (
                        <span className="text-[11px] text-slate-400 hidden sm:inline">
                          {sub.completedByName}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteSubStep(sub.id)}
                        aria-label={`Delete sub-step ${sub.title}`}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 cursor-pointer transition-opacity"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddSubStep} className="pt-1">
              <input
                type="text"
                value={newSubTitle}
                onChange={(e) => setNewSubTitle(e.target.value)}
                placeholder="+ Add sub-step (press Enter)..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
