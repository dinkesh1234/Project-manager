import { describe, expect, it } from 'vitest';
import {
  buildMasterPrompt,
  pickWhatNextTask,
  type ProjectDTO,
  type StepDTO,
} from '@task-manager/shared';

function makeStep(id: string, overrides: Partial<StepDTO> = {}): StepDTO {
  return {
    id,
    trackId: 't-fe',
    roomId: 'r1',
    title: `Task ${id}`,
    notes: null,
    priority: 'MEDIUM',
    dueDate: null,
    order: 0,
    isCompleted: false,
    completedAt: null,
    completedById: null,
    completedByName: null,
    claimedById: null,
    claimedByName: null,
    moduleKey: null,
    features: ['Attendance'],
    flowStage: 'Frontend',
    isStuck: false,
    stuckNote: null,
    version: 1,
    subSteps: [],
    ...overrides,
  };
}

function makeProject(steps: StepDTO[]): ProjectDTO {
  return {
    id: 'p1',
    roomId: 'r1',
    title: 'Campus Portal',
    idea: '# Overview\nA school portal for attendance and fees.\n\n## Features\n- Attendance\n- Fees Portal',
    projectType: 'school',
    detectedFeatures: ['Attendance', 'Fees'],
    modules: ['Login'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tracks: [
      {
        id: 't-fe',
        projectId: 'p1',
        roomId: 'r1',
        type: 'FRONTEND',
        title: 'Frontend',
        order: 0,
        steps,
      },
    ],
  };
}

describe('What Next? & Prompt Maker (All 4 Modes)', () => {
  it('picks high-priority unclaimed task in the current flow stage', () => {
    const project = makeProject([
      makeStep('low-unclaimed', { priority: 'LOW', flowStage: 'Frontend' }),
      makeStep('high-claimed', {
        priority: 'HIGH',
        claimedById: 'm1',
        claimedByName: 'Aman',
        flowStage: 'Frontend',
      }),
      makeStep('high-unclaimed', { priority: 'HIGH', flowStage: 'Frontend' }),
    ]);

    const next = pickWhatNextTask(project);
    expect(next?.step.id).toBe('high-unclaimed');
  });

  it('generates prompts for Full, Compact, Feature, and Task modes with Goal', () => {
    const task = makeStep('1', {
      title: 'Build Attendance Form',
      stuckNote: 'Checkbox state not syncing',
    });
    const project = makeProject([task]);

    const full = buildMasterPrompt(project, { mode: 'full', goal: 'Explain' });
    expect(full).toContain('Project Idea (Full):');
    expect(full).toContain('Goal: Explain');

    const compact = buildMasterPrompt(project, {
      mode: 'compact',
      goal: 'Step-by-step plan',
    });
    expect(compact).toContain('Project Summary (Compact):');
    expect(compact).toContain('Goal: Step-by-step plan');

    const feature = buildMasterPrompt(project, {
      mode: 'feature',
      selectedFeature: 'Attendance',
      goal: 'Write code',
    });
    expect(feature).toContain('Target Feature: Attendance');
    expect(feature).toContain('Build Attendance Form');

    const taskPrompt = buildMasterPrompt(project, {
      mode: 'task',
      selectedStep: task,
      goal: 'Fix an error',
      errorText: 'TypeError: cannot read properties of undefined',
    });
    expect(taskPrompt).toContain('Task: Build Attendance Form');
    expect(taskPrompt).toContain('TypeError: cannot read properties of undefined');
  });
});
