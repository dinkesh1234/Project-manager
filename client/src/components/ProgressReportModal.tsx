import { useMemo, useState } from 'react';
import type { ActivityDTO, ProjectDTO } from '@task-manager/shared';
import { Check, Copy, Download, FileBarChart2, X } from 'lucide-react';
import { buildProgressReportText } from '../utils/recommendations';

interface ProgressReportModalProps {
  project: ProjectDTO;
  activities: ActivityDTO[];
  onClose: () => void;
}

export function ProgressReportModal({
  project,
  activities,
  onClose,
}: ProgressReportModalProps) {
  const [copied, setCopied] = useState(false);

  const reportText = useMemo(
    () => buildProgressReportText(project, activities),
    [project, activities],
  );

  async function handleCopy() {
    await navigator.clipboard.writeText(reportText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/\s+/g, '-')}-progress-report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-report-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
    >
      <div className="max-w-2xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl space-y-4 my-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="progress-report-title"
              className="text-lg font-bold flex items-center gap-2"
            >
              <FileBarChart2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Progress Report
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A clean summary of your project progress, completed/pending tasks, stuck items, and recent work.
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

        <textarea
          readOnly
          rows={14}
          value={reportText}
          aria-label="Progress report text"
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
            onClick={handleDownload}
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
                Copy Report
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
