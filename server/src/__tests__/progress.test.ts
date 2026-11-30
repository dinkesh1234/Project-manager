import { describe, expect, it } from 'vitest';
import type { TrackDTO } from '@task-manager/shared';
import { calculateProgress } from '../services/progressService.js';

function makeTrack(
  id: string,
  type: TrackDTO['type'],
  subStates: boolean[][],
): TrackDTO {
  return {
    id,
    projectId: 'proj-1',
    roomId: 'room-1',
    type,
    title: type,
    order: 0,
    steps: subStates.map((subs, sIdx) => ({
      id: `${id}-step-${sIdx}`,
      trackId: id,
      roomId: 'room-1',
      title: `Step ${sIdx}`,
      notes: null,
      priority: 'MEDIUM',
      dueDate: null,
      order: sIdx,
      isCompleted: subs.length > 0 && subs.every(Boolean),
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
      subSteps: subs.map((done, subIdx) => ({
        id: `${id}-sub-${sIdx}-${subIdx}`,
        stepId: `${id}-step-${sIdx}`,
        roomId: 'room-1',
        title: `Sub ${subIdx}`,
        order: subIdx,
        isCompleted: done,
        completedAt: null,
        completedById: null,
        completedByName: null,
      })),
    })),
  };
}

describe('Progress Calculation', () => {
  it('computes overall and per-track percentages from sub-steps', () => {
    const tracks: TrackDTO[] = [
      makeTrack('t1', 'FRONTEND', [[true, true], [false, false]]), // 2/4 = 50%
      makeTrack('t2', 'BACKEND', [[true, false]]), // 1/2 = 50%
      makeTrack('t3', 'AI_FEATURES', [[true]]), // 1/1 = 100%
    ];

    const summary = calculateProgress(tracks);
    expect(summary.totalSubSteps).toBe(7);
    expect(summary.completedSubSteps).toBe(4);
    expect(summary.overallPercent).toBe(57);
    expect(summary.tracks['t1']!.percent).toBe(50);
    expect(summary.tracks['t2']!.percent).toBe(50);
    expect(summary.tracks['t3']!.percent).toBe(100);
  });

  it('returns 0% when there are no sub-steps', () => {
    const tracks: TrackDTO[] = [makeTrack('t1', 'FRONTEND', [[]])];
    const summary = calculateProgress(tracks);
    expect(summary.overallPercent).toBe(0);
    expect(summary.tracks['t1']!.percent).toBe(0);
  });
});
