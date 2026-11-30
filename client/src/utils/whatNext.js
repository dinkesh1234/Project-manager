import { getCurrentFlowStageName } from './promptGenerator';
const PRIORITY_RANK = {
    HIGH: 0,
    MEDIUM: 1,
    LOW: 2,
};
/**
 * Picks the best pending task to work on right now:
 * 1. Pending tasks in the current flow stage (falls back to all pending tasks).
 * 2. Prefers HIGH priority, then unclaimed tasks.
 */
export function pickWhatNextTask(project) {
    const currentStage = getCurrentFlowStageName(project);
    const allPending = [];
    for (const track of project.tracks) {
        for (const step of track.steps) {
            if (!step.isCompleted) {
                allPending.push({
                    step,
                    trackTitle: track.title,
                    stage: step.flowStage || currentStage,
                });
            }
        }
    }
    if (allPending.length === 0)
        return null;
    const inCurrentStage = allPending.filter((item) => item.stage === currentStage);
    const pool = inCurrentStage.length > 0 ? inCurrentStage : allPending;
    pool.sort((a, b) => {
        const pDiff = PRIORITY_RANK[a.step.priority] - PRIORITY_RANK[b.step.priority];
        if (pDiff !== 0)
            return pDiff;
        const aUnclaimed = a.step.claimedById ? 1 : 0;
        const bUnclaimed = b.step.claimedById ? 1 : 0;
        return aUnclaimed - bUnclaimed;
    });
    const best = pool[0];
    return {
        step: best.step,
        trackTitle: best.trackTitle,
        stageName: best.stage,
    };
}
