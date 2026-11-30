import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { FLOW_STAGE_IDS } from '@task-manager/shared';
import {
  claimStep,
  createStep,
  createSubStep,
  deleteStep,
  deleteSubStep,
  reorderSteps,
  toggleSubStep,
  updateStep,
  updateSubStep,
} from '../services/stepService.js';
import { emitToRoom } from '../sockets/socketServer.js';

const createStepSchema = z.object({
  trackId: z.string().min(1),
  title: z.string().trim().min(1, 'Step title is required').max(160),
  notes: z.string().max(2000).nullable().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().nullable().optional(),
  features: z.array(z.string().trim().min(1).max(60)).optional(),
  flowStage: z.enum(FLOW_STAGE_IDS).nullable().optional(),
  subSteps: z.array(z.string().trim().min(1).max(160)).optional(),
});

const updateStepSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  notes: z.string().max(2000).nullable().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().nullable().optional(),
  features: z.array(z.string().trim().min(1).max(60)).optional(),
  flowStage: z.enum(FLOW_STAGE_IDS).nullable().optional(),
  isStuck: z.boolean().optional(),
  stuckNote: z.string().max(500).nullable().optional(),
  isCompleted: z.boolean().optional(),
  version: z.number().int().min(1),
});

const reorderSchema = z.object({
  trackId: z.string().min(1),
  orderedStepIds: z.array(z.string().min(1)).min(1),
});

const claimSchema = z.object({
  action: z.enum(['claim', 'unclaim']),
});

const createSubStepSchema = z.object({
  title: z.string().trim().min(1, 'Sub-step title is required').max(160),
});

const toggleSubStepSchema = z.object({
  isCompleted: z.boolean(),
});

const updateSubStepSchema = z.object({
  title: z.string().trim().min(1).max(160),
});

export async function handleCreateStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = createStepSchema.parse(req.body);
    const result = await createStep(roomId, memberId, memberName, parsed);
    emitToRoom(roomId, 'step:updated', result.step);
    emitToRoom(roomId, 'activity:new', result.activity);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const stepId = String(req.params.stepId);
    const parsed = updateStepSchema.parse(req.body);
    const result = await updateStep(roomId, memberId, memberName, stepId, parsed);
    emitToRoom(roomId, 'step:updated', result.step);
    if (result.activity) emitToRoom(roomId, 'activity:new', result.activity);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const stepId = String(req.params.stepId);
    const result = await deleteStep(roomId, memberId, memberName, stepId);
    emitToRoom(roomId, 'step:deleted', {
      trackId: result.trackId,
      stepId: result.deletedStepId,
    });
    emitToRoom(roomId, 'activity:new', result.activity);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleReorderSteps(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const parsed = reorderSchema.parse(req.body);
    await reorderSteps(roomId, parsed.trackId, parsed.orderedStepIds);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function handleClaimStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const stepId = String(req.params.stepId);
    const parsed = claimSchema.parse(req.body);
    const result = await claimStep(roomId, memberId, memberName, stepId, parsed.action);
    emitToRoom(roomId, 'step:updated', result.step);
    emitToRoom(roomId, 'activity:new', result.activity);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleCreateSubStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const stepId = String(req.params.stepId);
    const parsed = createSubStepSchema.parse(req.body);
    const step = await createSubStep(roomId, stepId, parsed.title);
    emitToRoom(roomId, 'step:updated', step);
    res.status(201).json({ step });
  } catch (err) {
    next(err);
  }
}

export async function handleToggleSubStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const subStepId = String(req.params.subStepId);
    const parsed = toggleSubStepSchema.parse(req.body);
    const result = await toggleSubStep(
      roomId,
      memberId,
      memberName,
      subStepId,
      parsed.isCompleted,
    );
    emitToRoom(roomId, 'substep:toggled', { step: result.step });
    emitToRoom(roomId, 'activity:new', result.activity);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateSubStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const subStepId = String(req.params.subStepId);
    const parsed = updateSubStepSchema.parse(req.body);
    const step = await updateSubStep(roomId, subStepId, parsed.title);
    emitToRoom(roomId, 'step:updated', step);
    res.json({ step });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteSubStep(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const subStepId = String(req.params.subStepId);
    const step = await deleteSubStep(roomId, memberId, memberName, subStepId);
    emitToRoom(roomId, 'step:updated', step);
    res.json({ step });
  } catch (err) {
    next(err);
  }
}
