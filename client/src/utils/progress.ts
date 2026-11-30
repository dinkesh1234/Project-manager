import type { FeatureProgress, ProgressSummary, TrackDTO } from '@task-manager/shared';

export function calculateFeatureProgress(
  tracks: TrackDTO[],
  detectedFeatures: string[],
): FeatureProgress[] {
  const allSteps = tracks.flatMap((t) => t.steps);

  return detectedFeatures.map((featureName) => {
    const taggedSteps = allSteps.filter((s) => s.features.includes(featureName));
    let totalSubSteps = 0;
    let completedSubSteps = 0;

    for (const step of taggedSteps) {
      if (step.subSteps.length === 0) {
        totalSubSteps += 1;
        if (step.isCompleted) completedSubSteps += 1;
      } else {
        for (const sub of step.subSteps) {
          totalSubSteps += 1;
          if (sub.isCompleted) completedSubSteps += 1;
        }
      }
    }

    return {
      name: featureName,
      percent:
        totalSubSteps === 0 ? 0 : Math.round((completedSubSteps / totalSubSteps) * 100),
      completedSubSteps,
      totalSubSteps,
      taskCount: taggedSteps.length,
    };
  });
}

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
