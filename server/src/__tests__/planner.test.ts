import { describe, expect, it } from 'vitest';
import {
  detectModulesFromIdea,
  generateAdditionalModuleSteps,
  generateProjectPlan,
} from '../planner/plannerEngine.js';

describe('Planner Rule Engine', () => {
  it('detects modules from idea keywords and selected chips', () => {
    const modules = detectModulesFromIdea(
      'A student marketplace with real-time chat and stripe payment',
      ['Login'],
    );
    expect(modules).toContain('Login');
    expect(modules).toContain('Chat');
    expect(modules).toContain('Payments');
  });

  it('generates three tracks (Frontend, Backend, AI Features) with steps and sub-steps', () => {
    const plan = generateProjectPlan({
      idea: 'Simple task app',
      selectedModules: ['Database'],
    });
    expect(plan.tracks).toHaveLength(3);
    expect(plan.tracks.map((t) => t.type)).toEqual([
      'FRONTEND',
      'BACKEND',
      'AI_FEATURES',
    ]);
    expect(plan.tracks[1]!.steps.some((s) => s.moduleKey === 'Database')).toBe(true);
  });

  it('add module later does not duplicate existing modules', () => {
    const existingKeys = new Set(['BASE', 'Login']);
    const result = generateAdditionalModuleSteps(
      ['Login'],
      existingKeys,
      ['Login', 'Payments'],
    );
    expect(result.newlyAddedModules).toEqual(['Payments']);
    expect(result.stepsByTrack.FRONTEND.every((s) => s.moduleKey === 'Payments')).toBe(
      true,
    );
    expect(result.stepsByTrack.BACKEND.every((s) => s.moduleKey === 'Payments')).toBe(
      true,
    );
  });
});
