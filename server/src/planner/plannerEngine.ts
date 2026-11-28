import { createRequire } from 'node:module';
import type { Priority, TrackType } from '@task-manager/shared';
import { MODULE_CHIPS } from '@task-manager/shared';

const require = createRequire(import.meta.url);
const templates = require('./templates.json') as PlannerTemplatesFile;

interface TemplateStep {
  title: string;
  priority?: Priority;
  notes?: string;
  subSteps: string[];
}

interface ModuleTemplate {
  keywords: string[];
  tracks: Record<TrackType, TemplateStep[]>;
}

interface PlannerTemplatesFile {
  base: Record<TrackType, TemplateStep[]>;
  modules: Record<string, ModuleTemplate>;
}

export interface GeneratedStep {
  title: string;
  priority: Priority;
  notes: string | null;
  moduleKey: string | null;
  subSteps: string[];
}

export interface GeneratedTrack {
  type: TrackType;
  title: string;
  order: number;
  steps: GeneratedStep[];
}

const TRACK_ORDER: Array<{ type: TrackType; title: string; order: number }> = [
  { type: 'FRONTEND', title: 'Frontend', order: 0 },
  { type: 'BACKEND', title: 'Backend', order: 1 },
  { type: 'AI_FEATURES', title: 'AI Features', order: 2 },
];

/**
 * Combines explicitly selected module chips with modules detected via keyword matching
 * in the user's project idea text.
 */
export function detectModulesFromIdea(idea: string, selectedModules: string[]): string[] {
  const result = new Set<string>();
  const validChips = new Set<string>(MODULE_CHIPS);

  for (const mod of selectedModules) {
    if (validChips.has(mod)) {
      result.add(mod);
    }
  }

  const lowerIdea = idea.toLowerCase();
  for (const [moduleName, config] of Object.entries(templates.modules)) {
    if (config.keywords.some((kw) => lowerIdea.includes(kw.toLowerCase()))) {
      result.add(moduleName);
    }
  }

  return Array.from(result);
}

/**
 * Generates the initial 3-track project plan from base templates + matched modules.
 */
export function generateProjectPlan(input: {
  idea: string;
  selectedModules: string[];
}): { resolvedModules: string[]; tracks: GeneratedTrack[] } {
  const resolvedModules = detectModulesFromIdea(input.idea, input.selectedModules);

  const tracks: GeneratedTrack[] = TRACK_ORDER.map(({ type, title, order }) => {
    const steps: GeneratedStep[] = [];

    for (const baseStep of templates.base[type] ?? []) {
      steps.push({
        title: baseStep.title,
        priority: baseStep.priority ?? 'MEDIUM',
        notes: baseStep.notes ?? null,
        moduleKey: 'BASE',
        subSteps: [...baseStep.subSteps],
      });
    }

    for (const mod of resolvedModules) {
      const modSteps = templates.modules[mod]?.tracks[type] ?? [];
      for (const s of modSteps) {
        steps.push({
          title: s.title,
          priority: s.priority ?? 'MEDIUM',
          notes: s.notes ?? null,
          moduleKey: mod,
          subSteps: [...s.subSteps],
        });
      }
    }

    return { type, title, order, steps };
  });

  return { resolvedModules, tracks };
}

/**
 * Computes ONLY the new steps for modules that are not already present on the project.
 * Existing tracks, steps, sub-steps, claims, and completion progress are never touched.
 */
export function generateAdditionalModuleSteps(
  existingModules: string[],
  existingStepModuleKeys: Set<string>,
  modulesToAdd: string[],
): {
  newlyAddedModules: string[];
  stepsByTrack: Record<TrackType, GeneratedStep[]>;
} {
  const existingSet = new Set(existingModules);
  const newlyAddedModules: string[] = [];
  const stepsByTrack: Record<TrackType, GeneratedStep[]> = {
    FRONTEND: [],
    BACKEND: [],
    AI_FEATURES: [],
  };

  for (const mod of modulesToAdd) {
    const config = templates.modules[mod];
    if (!config) continue;

    if (!existingSet.has(mod)) {
      newlyAddedModules.push(mod);
      existingSet.add(mod);
    }

    // Avoid duplicating steps if this module's steps already exist
    if (existingStepModuleKeys.has(mod)) {
      continue;
    }

    for (const { type } of TRACK_ORDER) {
      for (const s of config.tracks[type] ?? []) {
        stepsByTrack[type].push({
          title: s.title,
          priority: s.priority ?? 'MEDIUM',
          notes: s.notes ?? null,
          moduleKey: mod,
          subSteps: [...s.subSteps],
        });
      }
    }
  }

  return { newlyAddedModules, stepsByTrack };
}
