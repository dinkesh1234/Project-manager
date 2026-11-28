import type { ProgressSummary, TrackDTO } from '@task-manager/shared';

/**
 * Calculates overall and per-track completion percentages from sub-steps.
 */
export function calculateProgress(tracks: TrackDTO[]): ProgressSummary {
  let totalSubSteps = 0;
  let completedSubSteps = 0;
  const trackMap: ProgressSummary['tracks'] = {};

  for (const track of tracks) {
    let trackTotal = 0;
    let trackCompleted = 0;

    for (const step of track.steps) {
      for (const sub of step.subSteps) {
        trackTotal += 1;
        if (sub.isCompleted) {
          trackCompleted += 1;
        }
      }
    }

    totalSubSteps += trackTotal;
    completedSubSteps += trackCompleted;

    trackMap[track.id] = {
      trackId: track.id,
      type: track.type,
      title: track.title,
      percent: trackTotal === 0 ? 0 : Math.round((trackCompleted / trackTotal) * 100),
      completedSubSteps: trackCompleted,
      totalSubSteps: trackTotal,
    };
  }

  return {
    overallPercent:
      totalSubSteps === 0 ? 0 : Math.round((completedSubSteps / totalSubSteps) * 100),
    completedSubSteps,
    totalSubSteps,
    tracks: trackMap,
  };
}
