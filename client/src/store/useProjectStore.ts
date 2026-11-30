import { create } from 'zustand';
import type { ActivityDTO, ProjectDTO, StepDTO } from '@task-manager/shared';
import {
  claimStepApi,
  getProjectApi,
  toggleSubStepApi,
  updateStepApi,
} from '../api/projectApi';
import { ApiError } from '../api/http';

export type TaskFilter = 'ALL' | 'MINE' | 'DONE';

interface ProjectState {
  project: ProjectDTO | null;
  activities: ActivityDTO[];
  filter: TaskFilter;
  selectedFeature: string | null;
  loading: boolean;
  error: string | null;
  conflictMessage: string | null;
  setProject: (project: ProjectDTO | null) => void;
  setActivities: (activities: ActivityDTO[]) => void;
  prependActivity: (activity: ActivityDTO) => void;
  setFilter: (filter: TaskFilter) => void;
  setSelectedFeature: (feature: string | null) => void;
  clearConflict: () => void;
  clearError: () => void;
  fetchProject: () => Promise<void>;
  applyStepUpdate: (updatedStep: StepDTO) => void;
  removeStepFromState: (trackId: string, stepId: string) => void;
  toggleSubStepOptimistic: (
    stepId: string,
    subStepId: string,
    isCompleted: boolean,
    memberId: string,
    memberName: string,
  ) => Promise<void>;
  toggleStepOptimistic: (
    step: StepDTO,
    isCompleted: boolean,
    memberId: string,
    memberName: string,
  ) => Promise<void>;
  claimStepOptimistic: (
    stepId: string,
    action: 'claim' | 'unclaim',
    memberId: string,
    memberName: string,
  ) => Promise<void>;
}

function replaceStepInProject(project: ProjectDTO, updated: StepDTO): ProjectDTO {
  return {
    ...project,
    tracks: project.tracks.map((track) =>
      track.id === updated.trackId
        ? {
            ...track,
            steps: track.steps.some((s) => s.id === updated.id)
              ? track.steps.map((s) => (s.id === updated.id ? updated : s))
              : [...track.steps, updated],
          }
        : track,
    ),
  };
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: null,
  activities: [],
  filter: 'ALL',
  selectedFeature: null,
  loading: false,
  error: null,
  conflictMessage: null,

  setProject: (project) => set({ project }),
  setActivities: (activities) => set({ activities }),
  prependActivity: (activity) =>
    set((state) => ({
      activities: state.activities.some((a) => a.id === activity.id)
        ? state.activities
        : [activity, ...state.activities].slice(0, 50),
    })),
  setFilter: (filter) => set({ filter }),
  setSelectedFeature: (selectedFeature) => set({ selectedFeature }),
  clearConflict: () => set({ conflictMessage: null }),
  clearError: () => set({ error: null }),

  fetchProject: async () => {
    set({ loading: true, error: null });
    try {
      const data = await getProjectApi();
      set({
        project: data.project,
        activities: data.activities,
        conflictMessage: null,
      });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to load project.',
      });
    } finally {
      set({ loading: false });
    }
  },

  applyStepUpdate: (updatedStep) => {
    set((state) => {
      if (!state.project) return state;
      return { project: replaceStepInProject(state.project, updatedStep) };
    });
  },

  removeStepFromState: (trackId, stepId) => {
    set((state) => {
      if (!state.project) return state;
      return {
        project: {
          ...state.project,
          tracks: state.project.tracks.map((t) =>
            t.id === trackId
              ? { ...t, steps: t.steps.filter((s) => s.id !== stepId) }
              : t,
          ),
        },
      };
    });
  },

  toggleSubStepOptimistic: async (
    stepId,
    subStepId,
    isCompleted,
    memberId,
    memberName,
  ) => {
    const prevProject = get().project;
    if (!prevProject) return;

    const nowIso = new Date().toISOString();
    const optimisticProject: ProjectDTO = {
      ...prevProject,
      tracks: prevProject.tracks.map((track) => ({
        ...track,
        steps: track.steps.map((step) => {
          if (step.id !== stepId) return step;
          const nextSubs = step.subSteps.map((sub) =>
            sub.id === subStepId
              ? {
                  ...sub,
                  isCompleted,
                  completedAt: isCompleted ? nowIso : null,
                  completedById: isCompleted ? memberId : null,
                  completedByName: isCompleted ? memberName : null,
                }
              : sub,
          );
          const allDone = nextSubs.length > 0 && nextSubs.every((s) => s.isCompleted);
          return {
            ...step,
            isCompleted: allDone,
            completedAt: allDone ? nowIso : null,
            completedById: allDone ? memberId : null,
            completedByName: allDone ? memberName : null,
            subSteps: nextSubs,
          };
        }),
      })),
    };

    set({ project: optimisticProject, error: null });

    try {
      const res = await toggleSubStepApi(subStepId, isCompleted);
      get().applyStepUpdate(res.step);
      get().prependActivity(res.activity);
    } catch (err) {
      set({
        project: prevProject,
        error: err instanceof Error ? err.message : 'Failed to update sub-step.',
      });
    }
  },

  toggleStepOptimistic: async (step, isCompleted, memberId, memberName) => {
    const prevProject = get().project;
    if (!prevProject) return;

    const nowIso = new Date().toISOString();
    const optimisticStep: StepDTO = {
      ...step,
      isCompleted,
      completedAt: isCompleted ? nowIso : null,
      completedById: isCompleted ? memberId : null,
      completedByName: isCompleted ? memberName : null,
      subSteps: step.subSteps.map((sub) => ({
        ...sub,
        isCompleted,
        completedAt: isCompleted ? nowIso : null,
        completedById: isCompleted ? memberId : null,
        completedByName: isCompleted ? memberName : null,
      })),
    };

    set({ project: replaceStepInProject(prevProject, optimisticStep), error: null });

    try {
      const res = await updateStepApi(step.id, {
        isCompleted,
        version: step.version,
      });
      get().applyStepUpdate(res.step);
      if (res.activity) get().prependActivity(res.activity);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        set({
          project: prevProject,
          conflictMessage: err.message,
        });
      } else {
        set({
          project: prevProject,
          error: err instanceof Error ? err.message : 'Failed to update step.',
        });
      }
    }
  },

  claimStepOptimistic: async (stepId, action, memberId, memberName) => {
    const prevProject = get().project;
    if (!prevProject) return;

    const optimisticProject: ProjectDTO = {
      ...prevProject,
      tracks: prevProject.tracks.map((track) => ({
        ...track,
        steps: track.steps.map((s) =>
          s.id === stepId
            ? {
                ...s,
                claimedById: action === 'claim' ? memberId : null,
                claimedByName: action === 'claim' ? memberName : null,
              }
            : s,
        ),
      })),
    };

    set({ project: optimisticProject, error: null });

    try {
      const res = await claimStepApi(stepId, action);
      get().applyStepUpdate(res.step);
      get().prependActivity(res.activity);
    } catch (err) {
      set({
        project: prevProject,
        error: err instanceof Error ? err.message : 'Failed to claim step.',
      });
    }
  },
}));
