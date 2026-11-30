import { describe, expect, it } from 'vitest';
import type { ProjectDTO, StepDTO, TrackDTO } from '@task-manager/shared';
import { analyzeIdeaText } from '../planner/ideaAnalyzer.js';
import { calculateFlowStages } from '../planner/flowEngine.js';
import { calculateFeatureProgress } from '../../../client/src/utils/progress.js';
import { buildMasterPrompt } from '../../../client/src/utils/promptGenerator.js';
import { pickWhatNextTask } from '../../../client/src/utils/recommendations.js';

function makeStep(overrides: Partial<StepDTO> = {}): StepDTO {
  return {
    id: 's1',
    trackId: 't1',
    roomId: 'r1',
    title: 'Sample Task',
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
    features: [],
    flowStage: 'Frontend',
    isStuck: false,
    stuckNote: null,
    version: 1,
    subSteps: [
      {
        id: 'sub1',
        stepId: 's1',
        roomId: 'r1',
        title: 'Sub 1',
        order: 0,
        isCompleted: false,
        completedAt: null,
        completedById: null,
        completedByName: null,
      },
    ],
    ...overrides,
  };
}

function makeProject(tracks: TrackDTO[]): ProjectDTO {
  return {
    id: 'p1',
    roomId: 'r1',
    title: 'Demo Project',
    idea: 'A comprehensive platform.\n# Features\n- Login and Dashboard\n'.repeat(200),
    projectType: 'school',
    detectedFeatures: ['Student Management', 'Fees'],
    modules: ['Login'],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tracks,
  };
}

describe('Upgraded Features, Flow, What Next, and Prompt Maker', () => {
  it('detects features on long ideas across 3 project types (school, business, e-commerce)', () => {
    const padding = 'General architecture notes.\n'.repeat(800); // > 20,000 chars

    const school = analyzeIdeaText(
      `# School Portal\n${padding}\n- Student Management\n- Teacher Tab\n- Attendance & Fees\n- Exam Results`,
    );
    expect(school.projectType).toBe('school');
    expect(school.detectedFeatures).toEqual(
      expect.arrayContaining(['Student Management', 'Teacher Tab', 'Attendance', 'Fees']),
    );

    const business = analyzeIdeaText(
      `# Business ERP\n${padding}\n- Customers CRM\n- Billing & Invoices\n- Inventory & Staff Payroll`,
    );
    expect(business.projectType).toBe('business');
    expect(business.detectedFeatures).toEqual(
      expect.arrayContaining(['Customers', 'Billing', 'Inventory', 'Staff']),
    );

    const ecommerce = analyzeIdeaText(
      `# Online Shop\n${padding}\n- Product Cart\n- Orders Tracking\n- Payment Gateway`,
    );
    expect(ecommerce.projectType).toBe('e-commerce');
    expect(ecommerce.detectedFeatures).toEqual(
      expect.arrayContaining(['Cart', 'Orders', 'Payment Gateway']),
    );
  });

  it('computes per-feature progress and supports feature filtering', () => {
    const tracks: TrackDTO[] = [
      {
        id: 't1',
        projectId: 'p1',
        roomId: 'r1',
        type: 'FRONTEND',
        title: 'Frontend',
        order: 0,
        steps: [
          makeStep({
            id: 's1',
            features: ['Student Management'],
            isCompleted: true,
            subSteps: [
              {
                id: 'sub1',
                stepId: 's1',
                roomId: 'r1',
                title: 'UI',
                order: 0,
                isCompleted: true,
                completedAt: null,
                completedById: null,
                completedByName: null,
              },
            ],
          }),
          makeStep({
            id: 's2',
            features: ['Fees'],
            isCompleted: false,
          }),
        ],
      },
    ];

    const fp = calculateFeatureProgress(tracks, ['Student Management', 'Fees']);
    expect(fp.find((f) => f.name === 'Student Management')?.percent).toBe(100);
    expect(fp.find((f) => f.name === 'Fees')?.percent).toBe(0);
  });

  it('calculates flow stages with Done, In progress, Next, and You are here', () => {
    const tracks: TrackDTO[] = [
      {
        id: 't1',
        projectId: 'p1',
        roomId: 'r1',
        type: 'BACKEND',
        title: 'Backend',
        order: 0,
        steps: [
          makeStep({
            id: 's1',
            flowStage: 'Setup',
            isCompleted: true,
            subSteps: [
              {
                id: 'sub1',
                stepId: 's1',
                roomId: 'r1',
                title: 'Init',
                order: 0,
                isCompleted: true,
                completedAt: null,
                completedById: null,
                completedByName: null,
              },
            ],
          }),
          makeStep({
            id: 's2',
            flowStage: 'Database',
            isCompleted: false,
          }),
        ],
      },
    ];

    const stages = calculateFlowStages(tracks);
    const setup = stages.find((s) => s.id === 'Setup')!;
    const db = stages.find((s) => s.id === 'Database')!;
    const backend = stages.find((s) => s.id === 'Backend')!;

    expect(setup.status).toBe('Done');
    expect(db.status).toBe('In progress');
    expect(db.isCurrent).toBe(true);
    expect(backend.isNext).toBe(true);
  });

  it('picks What next? preferring current stage, HIGH priority, then unclaimed', () => {
    const stepLow = makeStep({
      id: 'low',
      title: 'Low Priority',
      priority: 'LOW',
      flowStage: 'Setup',
    });
    const stepHighClaimed = makeStep({
      id: 'hc',
      title: 'High Claimed',
      priority: 'HIGH',
      claimedById: 'm1',
      flowStage: 'Setup',
    });
    const stepHighUnclaimed = makeStep({
      id: 'hu',
      title: 'High Unclaimed',
      priority: 'HIGH',
      claimedById: null,
      flowStage: 'Setup',
    });

    const project = makeProject([
      {
        id: 't1',
        projectId: 'p1',
        roomId: 'r1',
        type: 'FRONTEND',
        title: 'Frontend',
        order: 0,
        steps: [stepLow, stepHighClaimed, stepHighUnclaimed],
      },
    ]);

    expect(pickWhatNextTask(project)?.id).toBe('hu');
  });

  it('generates prompts for all 4 modes (full, compact, feature, task) with Goal', () => {
    const task = makeStep({
      id: 's1',
      title: 'Build Student Form',
      features: ['Student Management'],
      flowStage: 'Frontend',
      stuckNote: 'Validation fails on empty name',
    });
    const project = makeProject([
      {
        id: 't1',
        projectId: 'p1',
        roomId: 'r1',
        type: 'FRONTEND',
        title: 'Frontend',
        order: 0,
        steps: [task],
      },
    ]);

    const full = buildMasterPrompt(project, { mode: 'full', goal: 'Explain' });
    const compact = buildMasterPrompt(project, { mode: 'compact', goal: 'Step-by-step plan' });
    const feature = buildMasterPrompt(project, {
      mode: 'feature',
      selectedFeature: 'Student Management',
      goal: 'Write code',
    });
    const taskPrompt = buildMasterPrompt(project, {
      mode: 'task',
      selectedStep: task,
      goal: 'Fix an error',
      errorText: 'TypeError: Cannot read properties of null',
    });

    expect(full).toContain('Project Idea (Full):');
    expect(full).toContain('Goal: Explain');
    expect(compact).toContain('Project Summary (Compact):');
    expect(feature).toContain('Target Feature: Student Management');
    expect(taskPrompt).toContain('Task: Build Student Form');
    expect(taskPrompt).toContain('TypeError: Cannot read properties of null');
  });
});
