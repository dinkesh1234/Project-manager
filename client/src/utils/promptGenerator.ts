import type { ProjectDTO, StepDTO } from '@task-manager/shared';

export type PromptSizeMode = 'full' | 'compact' | 'task';

/**
 * Builds a concise summary of a long project idea using its opening section and headings.
 */
function buildCompactIdeaSummary(idea: string): string {
  const trimmed = idea.trim();
  if (trimmed.length <= 1200) {
    return trimmed;
  }

  const lines = trimmed.split(/\r?\n/);
  const firstParagraph = lines.slice(0, 8).join('\n').slice(0, 600).trim();
  const headings = lines
    .map((line) => line.trim())
    .filter(
      (line) =>
        /^#{1,4}\s+\S/.test(line) ||
        (/^[A-Z][A-Za-z0-9\s/&()-]{2,45}:$/.test(line) && line.length < 50),
    )
    .slice(0, 20);

  const parts = [`Overview:\n${firstParagraph}...`];
  if (headings.length > 0) {
    parts.push(`Key Sections:\n${headings.map((h) => `- ${h}`).join('\n')}`);
  }
  return parts.join('\n\n');
}

export function buildMasterPrompt(
  project: ProjectDTO,
  mode: PromptSizeMode,
  selectedStep?: StepDTO,
): string {
  const modulesLine =
    project.modules.length > 0 ? project.modules.join(', ') : 'Core setup';

  // "Task only" mode: just the selected task with minimal project context
  if (mode === 'task' && selectedStep) {
    const trackName =
      project.tracks.find((t) => t.id === selectedStep.trackId)?.title ?? 'Track';
    const subStepsText =
      selectedStep.subSteps.length > 0
        ? selectedStep.subSteps
            .map((sub) => `  - ${sub.isCompleted ? '[x]' : '[ ]'} ${sub.title}`)
            .join('\n')
        : '  (no sub-steps)';

    return [
      'You are my senior full-stack software engineer helping our team build one specific task.',
      '',
      `# Project: ${project.title}`,
      `Modules: ${modulesLine}`,
      '',
      '## Task I Need Help With Right Now',
      `Track: ${trackName}`,
      `Task: ${selectedStep.title}`,
      `Priority: ${selectedStep.priority}`,
      ...(selectedStep.notes ? [`Notes: ${selectedStep.notes}`] : []),
      'Sub-steps:',
      subStepsText,
      '',
      '## Instructions for AI',
      '1. Help me implement ONLY this task cleanly without breaking existing work.',
      '2. Explain the plan in simple terms first, then provide clean, modular, commented code.',
      '3. Include any edge cases, validation, and how to test that this task works.',
    ].join('\n');
  }

  const completedTasks: string[] = [];
  const pendingTasks: string[] = [];

  for (const track of project.tracks) {
    for (const step of track.steps) {
      const doneSubs = step.subSteps.filter((s) => s.isCompleted).length;
      const label = `[${track.title}] ${step.title} (${doneSubs}/${step.subSteps.length} sub-steps)`;
      if (step.isCompleted) {
        completedTasks.push(`- ${label}`);
      } else {
        pendingTasks.push(`- ${label}`);
      }
    }
  }

  const structureBlock = project.tracks
    .map((track) => {
      const stepsText =
        track.steps.length === 0
          ? '  (no steps yet)'
          : track.steps
              .map((s) => `  - ${s.isCompleted ? '[x]' : '[ ]'} ${s.title}`)
              .join('\n');
      return `${track.title}:\n${stepsText}`;
    })
    .join('\n\n');

  const ideaSection =
    mode === 'compact'
      ? `Project Idea (Compact Summary):\n${buildCompactIdeaSummary(project.idea)}`
      : `Project Idea (Full):\n${project.idea.trim()}`;

  return [
    'You are my senior full-stack software engineer helping our student/developer team build this project.',
    '',
    `# Project: ${project.title}`,
    `Modules: ${modulesLine}`,
    '',
    ideaSection,
    '',
    '## Architecture Tracks (Frontend / Backend / AI Features)',
    structureBlock,
    '',
    '## Progress Summary',
    'Completed:',
    completedTasks.length > 0 ? completedTasks.join('\n') : '- None yet',
    '',
    'Pending:',
    pendingTasks.length > 0 ? pendingTasks.join('\n') : '- All tasks completed!',
    '',
    '## Instructions for AI',
    '1. Review our current progress (Completed vs Pending) and recommend the best next step.',
    '2. Keep explanations beginner-friendly, code modular and commented, and avoid breaking completed features.',
    '3. Tell us which files to create/edit and how to verify the result.',
  ].join('\n');
}
