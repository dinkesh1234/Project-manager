import type {
  ActivityDTO,
  Priority,
  ProgressSummary,
  ProjectDTO,
  ProjectType,
  StepDTO,
} from '@task-manager/shared';
import { apiFetch } from './http';

export function getProjectApi(): Promise<{
  project: ProjectDTO | null;
  activities: ActivityDTO[];
  progress: ProgressSummary | null;
}> {
  return apiFetch('/api/project');
}

export function generateProjectApi(payload: {
  title: string;
  idea: string;
  modules: string[];
}): Promise<{ project: ProjectDTO; progress: ProgressSummary }> {
  return apiFetch('/api/project/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProjectIdeaApi(payload: {
  title?: string;
  idea: string;
}): Promise<{ project: ProjectDTO; progress: ProgressSummary }> {
  return apiFetch('/api/project/idea', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function analyzeIdeaApi(payload?: {
  idea?: string;
  projectType?: ProjectType;
}): Promise<{
  projectType: ProjectType;
  detectedFeatures: string[];
  project: ProjectDTO | null;
}> {
  return apiFetch('/api/project/analyze', {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}

export function updateProjectFeaturesApi(payload: {
  projectType?: ProjectType;
  detectedFeatures: string[];
  renameMap?: Record<string, string>;
}): Promise<{ project: ProjectDTO; progress: ProgressSummary }> {
  return apiFetch('/api/project/features', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function addModulesApi(modules: string[]): Promise<{
  project: ProjectDTO;
  progress: ProgressSummary;
}> {
  return apiFetch('/api/project/modules', {
    method: 'POST',
    body: JSON.stringify({ modules }),
  });
}

export function exportProjectApi(): Promise<{ project: ProjectDTO | null }> {
  return apiFetch('/api/project/export');
}

export function importProjectApi(payload: unknown): Promise<{
  project: ProjectDTO;
  progress: ProgressSummary;
}> {
  return apiFetch('/api/project/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getFlowStagesApi(): Promise<{
  stages: Array<{
    id: string;
    title: string;
    doneWhen: string;
    status: 'Done' | 'In progress' | 'Next';
    percent: number;
    completedTasks: number;
    totalTasks: number;
    isCurrent: boolean;
    isNext: boolean;
  }>;
}> {
  return apiFetch('/api/project/flow');
}

export function createStepApi(payload: {
  trackId: string;
  title: string;
  notes?: string | null;
  priority?: Priority;
  dueDate?: string | null;
  features?: string[];
  flowStage?: string | null;
  subSteps?: string[];
}): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  return apiFetch('/api/steps', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateStepApi(
  stepId: string,
  payload: {
    title?: string;
    notes?: string | null;
    priority?: Priority;
    dueDate?: string | null;
    features?: string[];
    flowStage?: string | null;
    isStuck?: boolean;
    stuckNote?: string | null;
    isCompleted?: boolean;
    version: number;
  },
): Promise<{ step: StepDTO; activity: ActivityDTO | null }> {
  return apiFetch(`/api/steps/${stepId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteStepApi(stepId: string): Promise<{
  deletedStepId: string;
  trackId: string;
  activity: ActivityDTO;
}> {
  return apiFetch(`/api/steps/${stepId}`, {
    method: 'DELETE',
  });
}

export function reorderStepsApi(
  trackId: string,
  orderedStepIds: string[],
): Promise<{ ok: boolean }> {
  return apiFetch('/api/steps/reorder', {
    method: 'PUT',
    body: JSON.stringify({ trackId, orderedStepIds }),
  });
}

export function claimStepApi(
  stepId: string,
  action: 'claim' | 'unclaim',
): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  return apiFetch(`/api/steps/${stepId}/claim`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export function createSubStepApi(
  stepId: string,
  title: string,
): Promise<{ step: StepDTO }> {
  return apiFetch(`/api/steps/${stepId}/substeps`, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
}

export function toggleSubStepApi(
  subStepId: string,
  isCompleted: boolean,
): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  return apiFetch(`/api/steps/substeps/${subStepId}/toggle`, {
    method: 'PATCH',
    body: JSON.stringify({ isCompleted }),
  });
}

export function deleteSubStepApi(subStepId: string): Promise<{ step: StepDTO }> {
  return apiFetch(`/api/steps/substeps/${subStepId}`, {
    method: 'DELETE',
  });
}
