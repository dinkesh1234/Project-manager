import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockSubStepFindFirst = vi.fn();
const mockStepFindFirst = vi.fn();
const mockActivityCreate = vi.fn();
const mockTransaction = vi.fn();

vi.mock('../prisma/client.js', () => ({
  prisma: {
    subStep: { findFirst: mockSubStepFindFirst },
    step: { findFirst: mockStepFindFirst },
    activity: { create: mockActivityCreate },
    $transaction: mockTransaction,
  },
}));

const { toggleSubStep, updateStep } = await import('../services/stepService.js');

describe('Nested Checkbox & Version Conflict Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('completes parent step when all sub-steps are completed', async () => {
    mockSubStepFindFirst.mockResolvedValueOnce({
      id: 'sub-2',
      stepId: 'step-1',
      roomId: 'room-1',
      title: 'Sub 2',
    });

    const mockTx = {
      subStep: {
        update: vi.fn(),
        findMany: vi.fn().mockResolvedValueOnce([
          { id: 'sub-1', isCompleted: true },
          { id: 'sub-2', isCompleted: true },
        ]),
      },
      step: {
        update: vi.fn().mockImplementation(async ({ data }) => ({
          id: 'step-1',
          trackId: 'track-1',
          roomId: 'room-1',
          title: 'Build Form',
          notes: null,
          priority: 'MEDIUM',
          dueDate: null,
          order: 0,
          isCompleted: data.isCompleted,
          completedAt: data.completedAt,
          completedById: data.completedById,
          completedByName: data.completedByName,
          claimedById: null,
          claimedByName: null,
          moduleKey: null,
          version: 2,
          subSteps: [],
        })),
      },
    };

    mockTransaction.mockImplementationOnce(async (fn) => fn(mockTx));
    mockActivityCreate.mockResolvedValueOnce({
      id: 'act-1',
      roomId: 'room-1',
      memberId: 'm1',
      actorName: 'Aman',
      action: 'SUBSTEP_COMPLETED',
      targetTitle: 'Sub 2',
      summary: 'Aman completed "Sub 2"',
      createdAt: new Date(),
    });

    const result = await toggleSubStep('room-1', 'm1', 'Aman', 'sub-2', true);
    expect(result.step.isCompleted).toBe(true);
    expect(result.step.completedByName).toBe('Aman');
  });

  it('un-completes parent step when any sub-step is unticked', async () => {
    mockSubStepFindFirst.mockResolvedValueOnce({
      id: 'sub-1',
      stepId: 'step-1',
      roomId: 'room-1',
      title: 'Sub 1',
    });

    const mockTx = {
      subStep: {
        update: vi.fn(),
        findMany: vi.fn().mockResolvedValueOnce([
          { id: 'sub-1', isCompleted: false },
          { id: 'sub-2', isCompleted: true },
        ]),
      },
      step: {
        update: vi.fn().mockImplementation(async ({ data }) => ({
          id: 'step-1',
          trackId: 'track-1',
          roomId: 'room-1',
          title: 'Build Form',
          notes: null,
          priority: 'MEDIUM',
          dueDate: null,
          order: 0,
          isCompleted: data.isCompleted,
          completedAt: data.completedAt,
          completedById: data.completedById,
          completedByName: data.completedByName,
          claimedById: null,
          claimedByName: null,
          moduleKey: null,
          version: 3,
          subSteps: [],
        })),
      },
    };

    mockTransaction.mockImplementationOnce(async (fn) => fn(mockTx));
    mockActivityCreate.mockResolvedValueOnce({
      id: 'act-2',
      roomId: 'room-1',
      memberId: 'm1',
      actorName: 'Aman',
      action: 'SUBSTEP_REOPENED',
      targetTitle: 'Sub 1',
      summary: 'Aman unchecked "Sub 1"',
      createdAt: new Date(),
    });

    const result = await toggleSubStep('room-1', 'm1', 'Aman', 'sub-1', false);
    expect(result.step.isCompleted).toBe(false);
    expect(result.step.completedByName).toBeNull();
  });

  it('throws 409 VERSION_CONFLICT when updating a step with stale version', async () => {
    mockStepFindFirst.mockResolvedValueOnce({
      id: 'step-1',
      roomId: 'room-1',
      version: 5,
      subSteps: [],
    });

    await expect(
      updateStep('room-1', 'm1', 'Aman', 'step-1', {
        title: 'Updated',
        version: 4,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'VERSION_CONFLICT',
    });
  });
});
