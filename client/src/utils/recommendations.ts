import type {
  ActivityDTO,
  MemberDTO,
  Priority,
  ProjectDTO,
  StepDTO,
} from '@task-manager/shared';
import { calculateFeatureProgress, calculateProgress } from './progress';
import { getCurrentFlowStageName } from './promptGenerator';

const PRIORITY_RANK: Record<Priority, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

/**
 * Picks the best next task to do:
 * first pending task in the current flow stage, preferring HIGH priority, then unclaimed.
 */
export function pickWhatNextTask(project: ProjectDTO): StepDTO | null {
  const currentStage = getCurrentFlowStageName(project);
  const allPending = project.tracks.flatMap((t) =>
    t.steps.filter((s) => !s.isCompleted),
  );
  if (allPending.length === 0) return null;

  const inCurrentStage = allPending.filter(
    (s) => (s.flowStage ?? currentStage) === currentStage,
  );
  const pool = inCurrentStage.length > 0 ? inCurrentStage : allPending;

  const sorted = [...pool].sort((a, b) => {
    const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    if (pDiff !== 0) return pDiff;
    const aUnclaimed = a.claimedById ? 1 : 0;
    const bUnclaimed = b.claimedById ? 1 : 0;
    return aUnclaimed - bUnclaimed;
  });

  return sorted[0] ?? null;
}

export interface TeammateSummary {
  member: MemberDTO;
  activeTasks: StepDTO[];
  completedCount: number;
  completedPercent: number;
  statusLabel: 'Free' | 'Busy';
}

export function buildTeamSummaries(
  project: ProjectDTO,
  members: MemberDTO[],
): TeammateSummary[] {
  const allSteps = project.tracks.flatMap((t) => t.steps);
  const totalTasks = allSteps.length;

  return members.map((member) => {
    const activeTasks = allSteps.filter(
      (s) => s.claimedById === member.id && !s.isCompleted,
    );
    const completedCount = allSteps.filter(
      (s) => s.isCompleted && s.completedById === member.id,
    ).length;

    return {
      member,
      activeTasks,
      completedCount,
      completedPercent:
        totalTasks === 0 ? 0 : Math.round((completedCount / totalTasks) * 100),
      statusLabel: activeTasks.length === 0 ? 'Free' : 'Busy',
    };
  });
}

export function buildProgressReportText(
  project: ProjectDTO,
  activities: ActivityDTO[],
): string {
  const overall = calculateProgress(project.tracks);
  const featureProg = calculateFeatureProgress(
    project.tracks,
    project.detectedFeatures,
  );
  const allSteps = project.tracks.flatMap((t) => t.steps);
  const completed = allSteps.filter((s) => s.isCompleted);
  const pending = allSteps.filter((s) => !s.isCompleted);
  const stuck = allSteps.filter((s) => s.isStuck);

  const lines: string[] = [
    `# Progress Report: ${project.title}`,
    `Overall Progress: ${overall.overallPercent}% (${overall.completedSubSteps}/${overall.totalSubSteps} sub-steps)`,
    '',
    '## Feature Breakdown',
    ...(featureProg.length > 0
      ? featureProg.map((f) => `- ${f.name}: ${f.percent}% (${f.taskCount} tasks)`)
      : ['- No features tagged yet']),
    '',
    `## Completed Tasks (${completed.length})`,
    ...(completed.length > 0
      ? completed.map(
          (s) =>
            `- [x] ${s.title}${s.completedByName ? ` (by ${s.completedByName})` : ''}`,
        )
      : ['- None yet']),
    '',
    `## Pending Tasks (${pending.length})`,
    ...(pending.length > 0
      ? pending.map(
          (s) =>
            `- [ ] ${s.title}${s.claimedByName ? ` (${s.claimedByName})` : ' (Unclaimed)'}`,
        )
      : ['- All tasks completed!']),
    '',
    `## Stuck Items (${stuck.length})`,
    ...(stuck.length > 0
      ? stuck.map((s) => `- ${s.title}${s.stuckNote ? `: ${s.stuckNote}` : ''}`)
      : ['- None']),
    '',
    '## Recent Activity',
    ...(activities.length > 0
      ? activities.slice(0, 10).map((a) => `- ${a.summary}`)
      : ['- No activity yet']),
  ];

  return lines.join('\n');
}
