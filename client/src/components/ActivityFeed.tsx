import type { ActivityDTO } from '@task-manager/shared';
import { History } from 'lucide-react';

interface ActivityFeedProps {
  activities: ActivityDTO[];
}

export function ActivityFeed({ activities }: ActivityFeedProps) {
  if (activities.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-center text-xs text-slate-500">
        No activity recorded yet.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <h3 className="text-sm font-semibold flex items-center gap-2 mb-3">
        <History className="h-4 w-4 text-indigo-500" />
        Recent Activity
      </h3>
      <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
        {activities.map((act) => (
          <li
            key={act.id}
            className="flex items-start justify-between gap-3 text-xs border-b border-slate-100 dark:border-slate-800/80 pb-2 last:border-0 last:pb-0"
          >
            <span className="text-slate-700 dark:text-slate-300">{act.summary}</span>
            <span className="text-slate-400 shrink-0">
              {new Date(act.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
