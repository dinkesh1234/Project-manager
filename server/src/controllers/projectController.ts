import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { MAX_IDEA_LENGTH, PROJECT_TYPES } from '@task-manager/shared';
import {
  addModulesToProject,
  analyzeProjectIdea,
  generateProjectForRoom,
  getProjectAndActivities,
  importProjectJson,
  updateProjectFeatures,
  updateProjectIdea,
} from '../services/projectService.js';
import { calculateProgress } from '../services/progressService.js';
import { calculateFlowStages, getFlowStageDefinitions } from '../planner/flowEngine.js';
import { emitToRoom } from '../sockets/socketServer.js';

const ideaTooLongMsg = `Project idea cannot exceed ${MAX_IDEA_LENGTH.toLocaleString()} characters.`;

const generateSchema = z.object({
  title: z.string().trim().min(1, 'Project title is required').max(120),
  idea: z
    .string()
    .trim()
    .min(1, 'Project idea is required')
    .max(MAX_IDEA_LENGTH, ideaTooLongMsg),
  modules: z.array(z.string()).default([]),
});

const updateIdeaSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  idea: z
    .string()
    .trim()
    .min(1, 'Project idea is required')
    .max(MAX_IDEA_LENGTH, ideaTooLongMsg),
});

const addModulesSchema = z.object({
  modules: z.array(z.string()).min(1, 'Select at least one module'),
});

const importSchema = z.object({
  title: z.string().trim().min(1).max(120),
  idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH, ideaTooLongMsg),
  modules: z.array(z.string()),
  tracks: z.array(
    z.object({
      type: z.enum(['FRONTEND', 'BACKEND', 'AI_FEATURES']),
      title: z.string().trim().min(1),
      order: z.number().int().min(0),
      steps: z.array(
        z.object({
          title: z.string().trim().min(1),
          notes: z.string().nullable().optional(),
          priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
          dueDate: z.string().nullable().optional(),
          isCompleted: z.boolean().optional(),
          moduleKey: z.string().nullable().optional(),
          subSteps: z.array(
            z.object({
              title: z.string().trim().min(1),
              isCompleted: z.boolean().optional(),
            }),
          ),
        }),
      ),
    }),
  ),
});

export async function handleGetProject(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const data = await getProjectAndActivities(roomId);
    const progress = data.project ? calculateProgress(data.project.tracks) : null;
    res.json({ ...data, progress });
  } catch (err) {
    next(err);
  }
}

export async function handleGenerateProject(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = generateSchema.parse(req.body);
    const project = await generateProjectForRoom(roomId, memberId, memberName, parsed);
    const progress = calculateProgress(project.tracks);
    emitToRoom(roomId, 'project:updated', { project });
    res.status(201).json({ project, progress });
  } catch (err) {
    next(err);
  }
}

export async function handleAddModules(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = addModulesSchema.parse(req.body);
    const project = await addModulesToProject(roomId, memberId, memberName, parsed.modules);
    const progress = calculateProgress(project.tracks);
    emitToRoom(roomId, 'project:updated', { project });
    res.json({ project, progress });
  } catch (err) {
    next(err);
  }
}

export async function handleExportProject(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const { project } = await getProjectAndActivities(roomId);
    res.json({ project });
  } catch (err) {
    next(err);
  }
}

export async function handleImportProject(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = importSchema.parse(req.body);
    const project = await importProjectJson(roomId, memberId, memberName, parsed);
    const progress = calculateProgress(project.tracks);
    emitToRoom(roomId, 'project:updated', { project });
    res.json({ project, progress });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProjectIdea(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = updateIdeaSchema.parse(req.body);
    const project = await updateProjectIdea(roomId, memberId, memberName, parsed);
    const progress = calculateProgress(project.tracks);
    emitToRoom(roomId, 'project:updated', { project });
    res.json({ project, progress });
  } catch (err) {
    next(err);
  }
}

const analyzeSchema = z.object({
  idea: z.string().max(MAX_IDEA_LENGTH).optional(),
  projectType: z.enum(PROJECT_TYPES).optional(),
});

export async function handleAnalyzeIdea(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = analyzeSchema.parse(req.body ?? {});
    const result = await analyzeProjectIdea(roomId, memberId, memberName, parsed);
    if (result.project) {
      emitToRoom(roomId, 'project:updated', { project: result.project });
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
}

const updateFeaturesSchema = z.object({
  projectType: z.enum(PROJECT_TYPES).optional(),
  detectedFeatures: z.array(z.string().trim().min(1).max(60)),
  renameMap: z.record(z.string()).optional(),
});

export async function handleGetFlow(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const { project } = await getProjectAndActivities(roomId);
    const stages = project
      ? calculateFlowStages(project.tracks)
      : getFlowStageDefinitions().map((d, idx) => ({
          ...d,
          status: 'Next' as const,
          percent: 0,
          completedTasks: 0,
          totalTasks: 0,
          isCurrent: idx === 0,
          isNext: idx === 1,
        }));
    res.json({ stages });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateFeatures(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = updateFeaturesSchema.parse(req.body);
    const project = await updateProjectFeatures(roomId, memberId, memberName, parsed);
    const progress = calculateProgress(project.tracks);
    emitToRoom(roomId, 'project:updated', { project });
    res.json({ project, progress });
  } catch (err) {
    next(err);
  }
}
