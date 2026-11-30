import type { ActivityDTO, ProjectDTO } from '@task-manager/shared';
import { calculateFeatureProgress, calculateProgress } from './progress';

export function buildProgressReport(
  project: ProjectDTO,
  activities: ActivityDTO[],
): string {
  const overall = calculateProgress(project.tracks);
  const features = calculateFeatureProgress(
    project.tracks,
    project.detectedFeatures,
  );
  const allSteps = project.tracks.flatMap((t) =>
    t.steps.map((s) => ({ track: t.title, step: s })),
  );

  const completed = allSteps.filter(({ step }) => step.isCompleted);
  const pending = allSteps.filter(({ step }) => !step.isCompleted);
  const stuck = allSteps.filter(({ step }) => step.isStuck);

  const lines: string[] = [
    `# Progress Report: ${project.title}`,
    `Generated: ${new Date().toLocaleString()}`,
    `Overall Progress: ${overall.overallPercent}% (${overall.completedSubSteps}/${overall.totalSubSteps} sub-steps)`,
    '',
    '## Feature Progress',
    ...(features.length > 0
      ? features.map((f) => `- ${f.name}: ${f.percent}% (${f.taskCount} tasks)`)
      : ['- No features tagged yet']),
    '',
    `## Completed Tasks (${completed.length})`,
    ...(completed.length > 0
      ? completed.map(
          ({ track, step }) =>
            `- [${track}] ${step.title}${step.completedByName ? ` (by ${step.completedByName})` : ''}`,
        )
      : ['- None yet']),
    '',
    `## Pending Tasks (${pending.length})`,
    ...(pending.length > 0
      ? pending.map(
          ({ track, step }) =>
            `- [${track}] ${step.title}${step.claimedByName ? ` (claimed by ${step.claimedByName})` : ' (unclaimed)'}`,
        )
      : ['- All tasks completed!']),
    '',
    `## Stuck Items (${stuck.length})`,
    ...(stuck.length > 0
      ? stuck.map(
          ({ track, step }) =>
            `- [${track}] ${step.title}${step.stuckNote ? `: ${step.stuckNote}` : ''}`,
        )
      : ['- None']),
    '',
    '## Recent Activity',
    ...(activities.length > 0
      ? activities.slice(0, 10).map((a) => `- ${a.summary}`)
      : ['- No recent activity']),
  ];

  return lines.join('\n');
}
