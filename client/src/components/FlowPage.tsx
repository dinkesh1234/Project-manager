import { useEffect, useState } from 'react';
import type { ProjectDTO } from '@task-manager/shared';
import { ArrowRight, CheckCircle2, Clock, Compass } from 'lucide-react';
import { getFlowStagesApi } from '../api/projectApi';

interface FlowStageView {
  id: string;
  title: string;
  doneWhen: string;
  status: 'Done' | 'In progress' | 'Next';
  percent: number;
  completedTasks: number;
  totalTasks: number;
  isCurrent: boolean;
  isNext: boolean;
}

interface FlowPageProps {
  project: ProjectDTO | null;
  onGoToTasks: () => void;
}

export function FlowPage({ project, onGoToTasks }: FlowPageProps) {
  const [stages, setStages] = useState<FlowStageView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadFlow() {
      setLoading(true);
      setError(null);
      try {
        const res = await getFlowStagesApi();
        if (!cancelled) setStages(res.stages);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load flow stages.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadFlow();
    return () => {
      cancelled = true;
    };
  }, [project]);

  if (!project) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <Compass className="h-8 w-8 text-indigo-500 mx-auto mb-2" />
        <h2 className="text-lg font-bold">Simple Flow</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Create your project plan on the Home screen first to see your 7-stage build flow.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Compass className="h-5 w-5 text-indigo-500" />
            Simple Build Flow
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Follow these 7 stages in order from Setup to Deploy. Each stage updates automatically as you complete tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToTasks}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium cursor-pointer"
        >
          View all tasks
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {loading && stages.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          Loading flow stages...
        </div>
      ) : (
        <ol className="space-y-3">
          {stages.map((stage, idx) => (
            <li
              key={stage.id}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                stage.isCurrent
                  ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20 ring-1 ring-indigo-500/30'
                  : stage.status === 'Done'
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      stage.status === 'Done'
                        ? 'bg-emerald-600 text-white'
                        : stage.isCurrent
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {stage.status === 'Done' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      idx + 1
                    )}
                  </span>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold">{stage.title}</h3>
                      {stage.isCurrent && (
                        <span className="rounded-full bg-indigo-600 text-white px-2.5 py-0.5 text-[11px] font-semibold">
                          You are here
                        </span>
                      )}
                      {stage.isNext && !stage.isCurrent && (
                        <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-semibold">
                          Up next
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      <span className="font-medium">Done when:</span> {stage.doneWhen}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {stage.completedTasks}/{stage.totalTasks} tasks
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      stage.status === 'Done'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : stage.status === 'In progress'
                          ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {stage.status === 'In progress' && <Clock className="h-3 w-3" />}
                    {stage.status} • {stage.percent}%
                  </span>
                </div>
              </div>

              <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    stage.status === 'Done' ? 'bg-emerald-500' : 'bg-indigo-600'
                  }`}
                  style={{ width: `${stage.percent}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
