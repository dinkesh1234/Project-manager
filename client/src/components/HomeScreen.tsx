import { useState } from 'react';
import type { ActivityDTO, MemberDTO, ProjectDTO, StepDTO } from '@task-manager/shared';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Compass,
  Copy,
  FileBarChart2,
  Hand,
  ListTodo,
  Sparkles,
  Users,
} from 'lucide-react';
import { updateStepApi } from '../api/projectApi';
import { useAuthStore } from '../store/useAuthStore';
import { useProjectStore } from '../store/useProjectStore';
import { calculateFeatureProgress, calculateProgress } from '../utils/progress';
import { buildMasterPrompt } from '../utils/promptGenerator';
import { buildTeamSummaries, pickWhatNextTask } from '../utils/recommendations';
import { ActivityFeed } from './ActivityFeed';
import { Avatar } from './Avatar';
import { PlannerWizard } from './PlannerWizard';
import { ProgressReportModal } from './ProgressReportModal';

interface HomeScreenProps {
  project: ProjectDTO | null;
  members: MemberDTO[];
  activities: ActivityDTO[];
  loading: boolean;
  onGoToTasks: (featureFilter?: string | null) => void;
  onGoToFlow: () => void;
  onOpenPromptMaker: (step?: StepDTO) => void;
}

function ProgressRing({ percent }: { percent: number }) {
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          strokeWidth="8"
          className="stroke-slate-100 dark:stroke-slate-800"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="stroke-indigo-600 transition-all duration-500"
        />
      </svg>
      <span className="absolute text-lg font-bold tabular-nums">{percent}%</span>
    </div>
  );
}

export function HomeScreen({
  project,
  members,
  activities,
  loading,
  onGoToTasks,
  onGoToFlow,
  onOpenPromptMaker,
}: HomeScreenProps) {
  const currentMember = useAuthStore((s) => s.member);
  const { claimStepOptimistic, applyStepUpdate, prependActivity } =
    useProjectStore();

  const [showWhatNext, setShowWhatNext] = useState(true);
  const [showReport, setShowReport] = useState(false);
  const [copiedStuckId, setCopiedStuckId] = useState<string | null>(null);

  if (loading && !project) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
        Loading your workspace...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-5">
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
  const allSteps = project.tracks.flatMap((t) => t.steps);
  const stuckSteps = allSteps.filter((s) => s.isStuck);
  const whatNextTask = pickWhatNextTask(project);
  const teamSummaries = buildTeamSummaries(project, members);

  async function handleCopyFixPrompt(step: StepDTO) {
    if (!project) return;
    const text = buildMasterPrompt(project, {
      mode: 'task',
      goal: 'Fix an error',
      selectedStep: step,
      errorText: step.stuckNote ?? `Stuck on task: ${step.title}`,
    });
    await navigator.clipboard.writeText(text);
    setCopiedStuckId(step.id);
    setTimeout(() => setCopiedStuckId(null), 1800);
  }

  async function handleMarkSolved(step: StepDTO) {
    try {
      const res = await updateStepApi(step.id, {
        isStuck: false,
        stuckNote: null,
        version: step.version,
      });
      applyStepUpdate(res.step);
      if (res.activity) prependActivity(res.activity);
    } catch {
      // Errors handled in store/refresh
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Hero: Overall Progress Ring + Primary Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-5">
          <ProgressRing percent={progress.overallPercent} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight">{project.title}</h2>
              <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 text-xs font-medium capitalize">
                {project.projectType}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {progress.completedSubSteps} of {progress.totalSubSteps} sub-steps completed
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onGoToTasks(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-xs font-medium cursor-pointer"
              >
                <ListTodo className="h-3.5 w-3.5" />
                Open Tasks
              </button>
              <button
                type="button"
                onClick={onGoToFlow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 text-indigo-500" />
                View Flow
              </button>
              <button
                type="button"
                onClick={() => onOpenPromptMaker()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Bot className="h-3.5 w-3.5 text-indigo-500" />
                Prompt Maker
              </button>
              <button
                type="button"
                onClick={() => setShowReport(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <FileBarChart2 className="h-3.5 w-3.5 text-emerald-500" />
                Progress Report
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Chips with Progress */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            Features Progress
          </h3>
          <button
            type="button"
            onClick={() => onGoToTasks(null)}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Manage features
          </button>
        </div>

        {featureProgress.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Paste your idea and click &ldquo;Analyze idea&rdquo; in Tasks to find features.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {featureProgress.map((fp) => (
              <button
                key={fp.name}
                type="button"
                onClick={() => onGoToTasks(fp.name)}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-indigo-400 px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors"
              >
                <span>{fp.name}</span>
                <span className="rounded-full bg-white dark:bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                  {fp.percent}%
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Middle Grid: What next? Card + Stuck Box */}
      <div className="grid sm:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                What next?
              </h3>
              <button
                type="button"
                onClick={() => setShowWhatNext((prev) => !prev)}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                {showWhatNext ? 'Hide' : 'Show best task'}
              </button>
            </div>

            {showWhatNext &&
              (whatNextTask ? (
                <div className="mt-3 rounded-xl border border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5">
                  <p className="text-sm font-semibold">{whatNextTask.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Stage: {whatNextTask.flowStage ?? 'Current'} • Priority:{' '}
                    {whatNextTask.priority}
                    {whatNextTask.claimedByName
                      ? ` • ${whatNextTask.claimedByName}`
                      : ' • Unclaimed'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {currentMember && !whatNextTask.claimedById && (
                      <button
                        type="button"
                        onClick={() =>
                          void claimStepOptimistic(
                            whatNextTask.id,
                            'claim',
                            currentMember.id,
                            currentMember.name,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        <Hand className="h-3.5 w-3.5" />
                        I&apos;ll do this
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenPromptMaker(whatNextTask)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium cursor-pointer"
                    >
                      <Bot className="h-3.5 w-3.5 text-indigo-500" />
                      Ask AI
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-emerald-600 dark:text-emerald-400">
                  All tasks are completed!
                </p>
              ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500" />
            Stuck ({stuckSteps.length})
          </h3>
          {stuckSteps.length === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              No stuck tasks right now. Everything is moving smoothly.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {stuckSteps.map((s) => (
                <li
                  key={s.id}
                  className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3 text-xs space-y-2"
                >
                  <div>
                    <p className="font-semibold text-rose-800 dark:text-rose-200">
                      {s.title}
                    </p>
                    {s.stuckNote && (
                      <p className="text-rose-600 dark:text-rose-300 mt-0.5">
                        {s.stuckNote}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyFixPrompt(s)}
                      className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-2.5 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedStuckId === s.id ? 'Copied!' : 'Copy fix prompt'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMarkSolved(s)}
                      className="rounded-md bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                    >
                      Mark as solved
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Team View */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold flex items-center gap-2 mb-3">
          <Users className="h-4 w-4 text-indigo-500" />
          Team View ({teamSummaries.length})
        </h3>
        <div className="grid sm:grid-cols-2 gap-3">
          {teamSummaries.map(({ member: m, activeTasks, completedCount, completedPercent, statusLabel }) => (
            <div
              key={m.id}
              className="rounded-xl border border-slate-100 dark:border-slate-800 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar
                    name={m.name}
                    isOnline={m.isOnline}
                    isOwner={m.role === 'OWNER'}
                    size="sm"
                  />
                  <div className="truncate">
                    <p className="text-sm font-semibold truncate">{m.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {m.isOnline ? 'Online' : 'Offline'} • {completedCount} done ({completedPercent}%)
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                    statusLabel === 'Free'
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>

              {activeTasks.length > 0 ? (
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="text-[11px] text-slate-400">Working on: </span>
                  {activeTasks.map((t) => t.title).join(', ')}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">No active tasks claimed.</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <ActivityFeed activities={activities} />

      {showReport && (
        <ProgressReportModal
          project={project}
          activities={activities}
          onClose={() => setShowReport(false)}
        />
      )}
    </div>
  );
}
