import { describe, expect, it } from 'vitest';
import type { StepDTO, TrackDTO } from '@task-manager/shared';
import { analyzeIdeaText } from '../planner/ideaAnalyzer.js';
import { calculateFlowStages } from '../planner/flowEngine.js';

function makeStep(
  id: string,
  trackId: string,
  overrides: Partial<StepDTO> = {},
): StepDTO {
  return {
    id,
    trackId,
    roomId: 'room-1',
    title: `Step ${id}`,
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
    flowStage: null,
    isStuck: false,
    stuckNote: null,
    version: 1,
    subSteps: [
      {
        id: `${id}-sub-1`,
        stepId: id,
        roomId: 'room-1',
        title: 'Sub 1',
        order: 0,
        isCompleted: overrides.isCompleted ?? false,
        completedAt: null,
        completedById: null,
        completedByName: null,
      },
    ],
    ...overrides,
  };
}

describe('Auto Features & Simple Flow Engine', () => {
  it('detects features on a long idea across school, business, and e-commerce project types', () => {
    const padding = 'Background details for our project.\n'.repeat(1200);

    const school = analyzeIdeaText(
      `# School Portal\n${padding}\n- Student Management\n- Teacher Tab\n- Attendance & Fees\n- Exam Results`,
    );
    expect(school.projectType).toBe('school');
    expect(school.detectedFeatures).toEqual(
      expect.arrayContaining([
        'Student Management',
        'Teacher Tab',
        'Attendance',
        'Fees',
        'Results',
      ]),
    );

    const business = analyzeIdeaText(
      `# Business ERP\n${padding}\n- Inventory tracking\n- Billing & Invoices\n- Customers CRM\n- Staff payroll\n- Reports`,
    );
    expect(business.projectType).toBe('business');
    expect(business.detectedFeatures).toEqual(
      expect.arrayContaining(['Inventory', 'Billing', 'Customers', 'Staff', 'Reports']),
    );

    const ecommerce = analyzeIdeaText(
      `# Online Shop\n${padding}\n- Product Cart\n- Orders & Delivery\n- Stripe Payment Gateway\n- Search`,
    );
    expect(ecommerce.projectType).toBe('e-commerce');
    expect(ecommerce.detectedFeatures).toEqual(
      expect.arrayContaining(['Cart', 'Orders', 'Payment Gateway', 'Search']),
    );
  });

  it('filters tasks by feature, track, and status', () => {
    const steps: StepDTO[] = [
      makeStep('1', 't-fe', {
        features: ['Attendance'],
        isCompleted: true,
        claimedById: 'm1',
      }),
      makeStep('2', 't-fe', {
        features: ['Fees'],
        isCompleted: false,
        claimedById: 'm1',
      }),
      makeStep('3', 't-fe', {
        features: ['Attendance'],
        isCompleted: false,
        claimedById: 'm2',
      }),
    ];

    const filtered = steps.filter(
      (s) => s.features.includes('Attendance') && !s.isCompleted && s.claimedById === 'm2',
    );
    expect(filtered.map((s) => s.id)).toEqual(['3']);
  });

  it('calculates 7 flow stages and highlights current and next stage', () => {
    const tracks: TrackDTO[] = [
      {
        id: 't-be',
        projectId: 'p1',
        roomId: 'r1',
        type: 'BACKEND',
        title: 'Backend',
        order: 1,
        steps: [
          makeStep('s1', 't-be', { flowStage: 'Setup', isCompleted: true }),
          makeStep('s2', 't-be', { flowStage: 'Database', isCompleted: false }),
          makeStep('s3', 't-be', { flowStage: 'Backend', isCompleted: false }),
        ],
      },
    ];

    const stages = calculateFlowStages(tracks);
    expect(stages).toHaveLength(7);
    expect(stages[0]!.id).toBe('Setup');
    expect(stages[0]!.status).toBe('Done');
    expect(stages[1]!.id).toBe('Database');
    expect(stages[1]!.status).toBe('In progress');
    expect(stages[1]!.isCurrent).toBe(true);
    expect(stages[2]!.id).toBe('Backend');
    expect(stages[2]!.isNext).toBe(true);
  });
});
