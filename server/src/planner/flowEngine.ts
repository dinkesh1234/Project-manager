import { createRequire } from 'node:module';
import type { FlowStageId, StepDTO, TrackDTO, TrackType } from '@task-manager/shared';

const require = createRequire(import.meta.url);
const flowStages = require('./flowStages.json') as FlowStageDefinition[];

export interface FlowStageDefinition {
  id: FlowStageId;
  title: string;
  doneWhen: string;
}

export type FlowStageStatus = 'Done' | 'In progress' | 'Next';

export interface ComputedFlowStage extends FlowStageDefinition {
  status: FlowStageStatus;
  percent: number;
  completedTasks: number;
  totalTasks: number;
  isCurrent: boolean;
  isNext: boolean;
}

export function getFlowStageDefinitions(): FlowStageDefinition[] {
  return flowStages;
}

/**
 * Automatically assigns a task to one of the 7 Flow stages using simple keyword & track rules.
 */
export function assignStepFlowStage(
  title: string,
  trackType: TrackType,
  moduleKey: string | null,
): FlowStageId {
  const lower = title.toLowerCase();

  if (/\b(deploy|hosting|vercel|render|docker|ci\/cd)\b/.test(lower)) {
    return 'Deploy';
  }
  if (/\b(test|vitest|jest|audit|verify|edge case)\b/.test(lower)) {
    return 'Testing';
  }
  if (/\b(database|schema|migration|prisma|sql|postgres)\b/.test(lower)) {
    return 'Database';
  }
  if (
    /\b(setup|initialize|config|env|environment|shell|navigation)\b/.test(lower) ||
    moduleKey === 'BASE'
  ) {
    return 'Setup';
  }
  if (trackType === 'AI_FEATURES') {
    return 'Features';
  }
  if (trackType === 'BACKEND') {
    return 'Backend';
  }
  return 'Frontend';
}

/**
 * Computes Done / In progress / Next status and progress % for each stage in order.
 */
export function calculateFlowStages(tracks: TrackDTO[]): ComputedFlowStage[] {
  const allSteps: Array<{ step: StepDTO; trackType: TrackType }> = [];
  for (const track of tracks) {
    for (const step of track.steps) {
      allSteps.push({ step, trackType: track.type });
    }
  }

  const raw = flowStages.map((stage) => {
    const stageSteps = allSteps
      .filter(({ step, trackType }) => {
        const assigned =
          (step.flowStage as FlowStageId | null) ??
          assignStepFlowStage(step.title, trackType, step.moduleKey);
        return assigned === stage.id;
      })
      .map(({ step }) => step);

    let totalUnits = 0;
    let doneUnits = 0;
    let completedTasks = 0;

    for (const s of stageSteps) {
      if (s.isCompleted) completedTasks += 1;
      if (s.subSteps.length === 0) {
        totalUnits += 1;
        if (s.isCompleted) doneUnits += 1;
      } else {
        for (const sub of s.subSteps) {
          totalUnits += 1;
          if (sub.isCompleted) doneUnits += 1;
        }
      }
    }

    const percent = totalUnits === 0 ? 0 : Math.round((doneUnits / totalUnits) * 100);
    return {
      ...stage,
      percent,
      completedTasks,
      totalTasks: stageSteps.length,
    };
  });

  // Determine current ("You are here") stage = first stage with tasks that is not 100% done
  let currentIndex = raw.findIndex((s) => s.totalTasks > 0 && s.percent < 100);
  if (currentIndex === -1 && raw.some((s) => s.totalTasks > 0)) {
    currentIndex = raw.length - 1;
  }

  const nextIndex =
    currentIndex >= 0 && currentIndex + 1 < raw.length ? currentIndex + 1 : -1;

  return raw.map((s, idx) => {
    const status: FlowStageStatus =
      s.totalTasks > 0 && s.percent === 100
        ? 'Done'
        : idx === currentIndex || (s.percent > 0 && s.percent < 100)
          ? 'In progress'
          : 'Next';

    return {
      ...s,
      status,
      isCurrent: idx === currentIndex,
      isNext: idx === nextIndex,
    };
  });
}
