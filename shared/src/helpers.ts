import type { FlowStageId, Priority, ProjectDTO, StepDTO, TrackType } from './index.js';

export type PromptSizeMode = 'full' | 'compact' | 'feature' | 'task';

export type PromptGoal =
  | 'Explain'
  | 'Step-by-step plan'
  | 'Write code'
  | 'Fix an error'
  | 'Review my code';

export const PROMPT_GOALS: PromptGoal[] = [
  'Explain',
  'Step-by-step plan',
  'Write code',
  'Fix an error',
  'Review my code',
];

const STAGE_ORDER: FlowStageId[] = [
  'Setup',
  'Database',
  'Backend',
  'Frontend',
  'Features',
  'Testing',
  'Deploy',
];

const PRIORITY_RANK: Record<Priority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

function inferStage(step: StepDTO, trackType: TrackType): FlowStageId {
  if (step.flowStage && STAGE_ORDER.includes(step.flowStage as FlowStageId)) {
    return step.flowStage as FlowStageId;
  }
  const lower = step.title.toLowerCase();
  if (/\b(deploy|hosting|vercel|render|docker)\b/.test(lower)) return 'Deploy';
  if (/\b(test|vitest|jest|audit|verify)\b/.test(lower)) return 'Testing';
  if (/\b(database|schema|migration|prisma|sql)\b/.test(lower)) return 'Database';
  if (/\b(setup|initialize|config|env|shell)\b/.test(lower) || step.moduleKey === 'BASE') {
    return 'Setup';
  }
  if (trackType === 'AI_FEATURES') return 'Features';
  if (trackType === 'BACKEND') return 'Backend';
  return 'Frontend';
}

/**
 * Returns the name of the current flow stage (first stage with incomplete tasks).
 */
export function getCurrentFlowStageName(project: ProjectDTO): FlowStageId {
  for (const stage of STAGE_ORDER) {
    const stageSteps: StepDTO[] = [];
    for (const track of project.tracks) {
      for (const step of track.steps) {
        if (inferStage(step, track.type) === stage) {
          stageSteps.push(step);
        }
      }
    }
    if (stageSteps.some((s) => !s.isCompleted)) {
      return stage;
    }
  }
  return 'Deploy';
}

/**
 * Picks the best pending task to work on right now:
 * 1. Pending tasks in the current flow stage (falls back to all pending tasks).
 * 2. Prefers HIGH priority, then unclaimed tasks.
 */
export function pickWhatNextTask(project: ProjectDTO): {
  step: StepDTO;
  trackTitle: string;
  stageName: string;
} | null {
  const currentStage = getCurrentFlowStageName(project);
  const allPending: Array<{ step: StepDTO; trackTitle: string; stage: string }> = [];

  for (const track of project.tracks) {
    for (const step of track.steps) {
      if (!step.isCompleted) {
        allPending.push({
          step,
          trackTitle: track.title,
          stage: step.flowStage || currentStage,
        });
      }
    }
  }

  if (allPending.length === 0) return null;

  const inCurrentStage = allPending.filter((item) => item.stage === currentStage);
  const pool = inCurrentStage.length > 0 ? inCurrentStage : allPending;

  pool.sort((a, b) => {
    const pDiff = PRIORITY_RANK[a.step.priority] - PRIORITY_RANK[b.step.priority];
    if (pDiff !== 0) return pDiff;

    const aUnclaimed = a.step.claimedById ? 1 : 0;
    const bUnclaimed = b.step.claimedById ? 1 : 0;
    return aUnclaimed - bUnclaimed;
  });

  const best = pool[0]!;
  return {
    step: best.step,
    trackTitle: best.trackTitle,
    stageName: best.stage,
  };
}

function buildCompactIdeaSummary(idea: string): string {
  const trimmed = idea.trim();
  if (trimmed.length <= 1200) return trimmed;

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

function buildGoalInstructions(goal: PromptGoal, errorText?: string): string[] {
  const base = [
    `- Goal: ${goal}`,
    '- Audience: Beginner / non-professional developer. Explain in simple, plain words.',
    '- Stack & Tools: Use free and open-source tools only.',
    '- Output format: Give exact file paths to create or edit, clean commented code, and clear steps on how to test.',
  ];

  if (goal === 'Fix an error') {
    return [
      ...base,
      '',
      'Error / Issue to Fix:',
      errorText?.trim() || '(No error text pasted yet — please describe the error.)',
    ];
  }
  if (goal === 'Explain') {
    return [...base, '- Focus on explaining how this works in plain language before showing code.'];
  }
  if (goal === 'Step-by-step plan') {
    return [...base, '- Give a numbered step-by-step plan I can follow one small step at a time.'];
  }
  if (goal === 'Review my code') {
    return [...base, '- Check for bugs, missing edge cases, security issues, and simpler ways to write it.'];
  }
  return [...base, '- Write clean, modular, copy-ready code without breaking completed work.'];
}

export interface BuildPromptOptions {
  mode: PromptSizeMode;
  goal?: PromptGoal;
  selectedFeature?: string;
  selectedStep?: StepDTO;
  errorText?: string;
}

export function buildMasterPrompt(
  project: ProjectDTO,
  options: BuildPromptOptions | PromptSizeMode,
  legacyStep?: StepDTO,
): string {
  const opts: BuildPromptOptions =
    typeof options === 'string'
      ? { mode: options, selectedStep: legacyStep, goal: 'Write code' }
      : options;

  const goal: PromptGoal = opts.goal ?? 'Write code';
  const currentStage = getCurrentFlowStageName(project);
  const featuresLine =
    project.detectedFeatures.length > 0
      ? project.detectedFeatures.join(', ')
      : project.modules.length > 0
        ? project.modules.join(', ')
        : 'Core setup';

  const completedTasks: string[] = [];
  const pendingTasks: string[] = [];

  for (const track of project.tracks) {
    for (const step of track.steps) {
      const doneSubs = step.subSteps.filter((s) => s.isCompleted).length;
      const label = `[${track.title}] ${step.title} (${doneSubs}/${step.subSteps.length} sub-steps)`;
      if (step.isCompleted) completedTasks.push(`- ${label}`);
      else pendingTasks.push(`- ${label}`);
    }
  }

  if (opts.mode === 'task' && opts.selectedStep) {
    const step = opts.selectedStep;
    const trackName =
      project.tracks.find((t) => t.id === step.trackId)?.title ?? 'Track';
    const subStepsText =
      step.subSteps.length > 0
        ? step.subSteps
            .map((sub) => `  - ${sub.isCompleted ? '[x]' : '[ ]'} ${sub.title}`)
            .join('\n')
        : '  (no sub-steps)';

    return [
      'You are my senior full-stack software engineer helping our team build one specific task.',
      '',
      `# Project: ${project.title} (${project.projectType})`,
      `Current Flow Stage: ${currentStage}`,
      `Feature(s): ${step.features.length > 0 ? step.features.join(', ') : opts.selectedFeature || 'General'}`,
      '',
      '## Task I Need Help With',
      `Track: ${trackName}`,
      `Task: ${step.title}`,
      `Priority: ${step.priority}`,
      ...(step.notes ? [`Notes: ${step.notes}`] : []),
      ...(step.stuckNote ? [`Stuck Note: ${step.stuckNote}`] : []),
      'Sub-steps:',
      subStepsText,
      '',
      '## Progress Context',
      `Completed (${completedTasks.length}): ${completedTasks.slice(0, 5).join('; ') || 'None yet'}`,
      `Pending (${pendingTasks.length}): ${pendingTasks.slice(0, 5).join('; ') || 'None'}`,
      '',
      '## Instructions for AI',
      ...buildGoalInstructions(goal, opts.errorText),
    ].join('\n');
  }

  if (opts.mode === 'feature') {
    const featureName = opts.selectedFeature || project.detectedFeatures[0] || 'Core';
    const featureSteps = project.tracks.flatMap((t) =>
      t.steps
        .filter((s) => s.features.includes(featureName))
        .map((s) => ({ track: t.title, step: s })),
    );

    const featDone = featureSteps
      .filter(({ step }) => step.isCompleted)
      .map(({ track, step }) => `- [${track}] ${step.title}`);
    const featPending = featureSteps
      .filter(({ step }) => !step.isCompleted)
      .map(({ track, step }) => `- [${track}] ${step.title}`);

    return [
      'You are my senior full-stack software engineer helping our team build one feature.',
      '',
      `# Project: ${project.title} (${project.projectType})`,
      `Target Feature: ${featureName}`,
      `Current Flow Stage: ${currentStage}`,
      '',
      `Project Summary:\n${buildCompactIdeaSummary(project.idea)}`,
      '',
      `## Tasks for "${featureName}"`,
      'Completed:',
      featDone.length > 0 ? featDone.join('\n') : '- None yet',
      '',
      'Pending:',
      featPending.length > 0 ? featPending.join('\n') : '- No pending tasks tagged for this feature yet',
      '',
      '## Instructions for AI',
      ...buildGoalInstructions(goal, opts.errorText),
    ].join('\n');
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
    opts.mode === 'compact'
      ? `Project Summary (Compact):\n${buildCompactIdeaSummary(project.idea)}`
      : `Project Idea (Full):\n${project.idea.trim()}`;

  return [
    'You are my senior full-stack software engineer helping our team build this project.',
    '',
    `# Project: ${project.title} (${project.projectType})`,
    `Features: ${featuresLine}`,
    `Current Flow Stage: ${currentStage}`,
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
    ...buildGoalInstructions(goal, opts.errorText),
  ].join('\n');
}
