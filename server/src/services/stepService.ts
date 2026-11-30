import type { ActivityDTO, Priority, StepDTO } from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { AppError } from '../middleware/errorHandler.js';
import { assignStepFlowStage } from '../planner/flowEngine.js';
import { toActivityDTO, toStepDTO } from './projectService.js';

async function getStepOrThrow(roomId: string, stepId: string) {
  const step = await prisma.step.findFirst({
    where: { id: stepId, roomId },
    include: { subSteps: { orderBy: { order: 'asc' } } },
  });
  if (!step) {
    throw new AppError(404, 'STEP_NOT_FOUND', 'Step not found in this room.');
  }
  return step;
}

export async function createStep(
  roomId: string,
  memberId: string,
  memberName: string,
  input: {
    trackId: string;
    title: string;
    notes?: string | null;
    priority?: Priority;
    dueDate?: string | null;
    features?: string[];
    flowStage?: string | null;
    subSteps?: string[];
  },
): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  const track = await prisma.track.findFirst({
    where: { id: input.trackId, roomId },
    include: { steps: { select: { order: true } } },
  });
  if (!track) {
    throw new AppError(404, 'TRACK_NOT_FOUND', 'Track not found in this room.');
  }

  const nextOrder = track.steps.reduce((max, s) => Math.max(max, s.order), -1) + 1;

  const created = await prisma.step.create({
    data: {
      trackId: track.id,
      roomId,
      title: input.title.trim(),
      notes: input.notes?.trim() || null,
      priority: input.priority ?? 'MEDIUM',
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      features: input.features ?? [],
      flowStage:
        input.flowStage ?? assignStepFlowStage(input.title, track.type, null),
      order: nextOrder,
      subSteps: {
        create: (input.subSteps ?? []).map((title, idx) => ({
          roomId,
          title: title.trim(),
          order: idx,
        })),
      },
    },
    include: { subSteps: { orderBy: { order: 'asc' } } },
  });

  const activity = await prisma.activity.create({
    data: {
      roomId,
      memberId,
      actorName: memberName,
      action: 'STEP_CREATED',
      targetTitle: created.title,
      summary: `${memberName} added step "${created.title}"`,
    },
  });

  return { step: toStepDTO(created), activity: toActivityDTO(activity) };
}

export async function updateStep(
  roomId: string,
  memberId: string,
  memberName: string,
  stepId: string,
  input: {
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
  const existing = await getStepOrThrow(roomId, stepId);

  if (existing.version !== input.version) {
    throw new AppError(
      409,
      'VERSION_CONFLICT',
      'Someone else changed this step. Please reload to see the latest version.',
    );
  }

  const now = new Date();
  const completionChanged =
    typeof input.isCompleted === 'boolean' && input.isCompleted !== existing.isCompleted;
  const stuckChanged =
    typeof input.isStuck === 'boolean' && input.isStuck !== existing.isStuck;

  const updated = await prisma.$transaction(async (tx) => {
    if (completionChanged && existing.subSteps.length > 0) {
      await tx.subStep.updateMany({
        where: { stepId: existing.id, roomId },
        data: {
          isCompleted: input.isCompleted,
          completedAt: input.isCompleted ? now : null,
          completedById: input.isCompleted ? memberId : null,
          completedByName: input.isCompleted ? memberName : null,
        },
      });
    }

    return tx.step.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.features !== undefined ? { features: input.features } : {}),
        ...(input.flowStage !== undefined ? { flowStage: input.flowStage } : {}),
        ...(input.isStuck !== undefined ? { isStuck: input.isStuck } : {}),
        ...(input.stuckNote !== undefined
          ? { stuckNote: input.stuckNote?.trim() || null }
          : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {}),
        ...(completionChanged
          ? {
              isCompleted: input.isCompleted,
              completedAt: input.isCompleted ? now : null,
              completedById: input.isCompleted ? memberId : null,
              completedByName: input.isCompleted ? memberName : null,
            }
          : {}),
        version: { increment: 1 },
      },
      include: { subSteps: { orderBy: { order: 'asc' } } },
    });
  });

  let activity: ActivityDTO | null = null;
  if (completionChanged) {
    const act = await prisma.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: input.isCompleted ? 'STEP_COMPLETED' : 'STEP_REOPENED',
        targetTitle: updated.title,
        summary: input.isCompleted
          ? `${memberName} completed "${updated.title}"`
          : `${memberName} reopened "${updated.title}"`,
      },
    });
    activity = toActivityDTO(act);
  } else if (stuckChanged) {
    const act = await prisma.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: input.isStuck ? 'STEP_STUCK' : 'STEP_SOLVED',
        targetTitle: updated.title,
        summary: input.isStuck
          ? `${memberName} marked "${updated.title}" as stuck`
          : `${memberName} marked "${updated.title}" as solved`,
      },
    });
    activity = toActivityDTO(act);
  } else if (stuckChanged) {
    const act = await prisma.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: input.isStuck ? 'STEP_STUCK' : 'STEP_UNSTUCK',
        targetTitle: updated.title,
        summary: input.isStuck
          ? `${memberName} marked "${updated.title}" as stuck`
          : `${memberName} marked "${updated.title}" as solved`,
      },
    });
    activity = toActivityDTO(act);
  }

  return { step: toStepDTO(updated), activity };
}

export async function deleteStep(
  roomId: string,
  memberId: string,
  memberName: string,
  stepId: string,
): Promise<{ deletedStepId: string; trackId: string; activity: ActivityDTO }> {
  const existing = await getStepOrThrow(roomId, stepId);
  await prisma.step.delete({ where: { id: existing.id } });

  const act = await prisma.activity.create({
    data: {
      roomId,
      memberId,
      actorName: memberName,
      action: 'STEP_DELETED',
      targetTitle: existing.title,
      summary: `${memberName} removed step "${existing.title}"`,
    },
  });

  return {
    deletedStepId: existing.id,
    trackId: existing.trackId,
    activity: toActivityDTO(act),
  };
}

export async function reorderSteps(
  roomId: string,
  trackId: string,
  orderedStepIds: string[],
): Promise<void> {
  const track = await prisma.track.findFirst({ where: { id: trackId, roomId } });
  if (!track) {
    throw new AppError(404, 'TRACK_NOT_FOUND', 'Track not found in this room.');
  }

  await prisma.$transaction(
    orderedStepIds.map((id, idx) =>
      prisma.step.updateMany({
        where: { id, trackId, roomId },
        data: { order: idx },
      }),
    ),
  );
}

export async function claimStep(
  roomId: string,
  memberId: string,
  memberName: string,
  stepId: string,
  action: 'claim' | 'unclaim',
): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  const existing = await getStepOrThrow(roomId, stepId);

  const updated = await prisma.step.update({
    where: { id: existing.id },
    data: {
      claimedById: action === 'claim' ? memberId : null,
      claimedByName: action === 'claim' ? memberName : null,
      version: { increment: 1 },
    },
    include: { subSteps: { orderBy: { order: 'asc' } } },
  });

  const act = await prisma.activity.create({
    data: {
      roomId,
      memberId,
      actorName: memberName,
      action: action === 'claim' ? 'STEP_CLAIMED' : 'STEP_UNCLAIMED',
      targetTitle: updated.title,
      summary:
        action === 'claim'
          ? `${memberName} claimed "${updated.title}"`
          : `${memberName} unclaimed "${updated.title}"`,
    },
  });

  return { step: toStepDTO(updated), activity: toActivityDTO(act) };
}

export async function createSubStep(
  roomId: string,
  stepId: string,
  title: string,
): Promise<StepDTO> {
  const existing = await getStepOrThrow(roomId, stepId);
  const nextOrder = existing.subSteps.reduce((max, s) => Math.max(max, s.order), -1) + 1;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.subStep.create({
      data: {
        stepId: existing.id,
        roomId,
        title: title.trim(),
        order: nextOrder,
      },
    });

    // Adding a new incomplete sub-step un-completes the parent step
    return tx.step.update({
      where: { id: existing.id },
      data: {
        isCompleted: false,
        completedAt: null,
        completedById: null,
        completedByName: null,
        version: { increment: 1 },
      },
      include: { subSteps: { orderBy: { order: 'asc' } } },
    });
  });

  return toStepDTO(updated);
}

/**
 * Toggles a sub-step and enforces the nested-checkbox rules on the server:
 * - If all sub-steps are completed, parent step becomes completed.
 * - If any sub-step is incomplete, parent step becomes incomplete.
 */
export async function toggleSubStep(
  roomId: string,
  memberId: string,
  memberName: string,
  subStepId: string,
  isCompleted: boolean,
): Promise<{ step: StepDTO; activity: ActivityDTO }> {
  const subStep = await prisma.subStep.findFirst({
    where: { id: subStepId, roomId },
  });
  if (!subStep) {
    throw new AppError(404, 'SUBSTEP_NOT_FOUND', 'Sub-step not found in this room.');
  }

  const now = new Date();
  const updatedStep = await prisma.$transaction(async (tx) => {
    await tx.subStep.update({
      where: { id: subStep.id },
      data: {
        isCompleted,
        completedAt: isCompleted ? now : null,
        completedById: isCompleted ? memberId : null,
        completedByName: isCompleted ? memberName : null,
      },
    });

    const allSiblings = await tx.subStep.findMany({
      where: { stepId: subStep.stepId, roomId },
      orderBy: { order: 'asc' },
    });

    const allDone = allSiblings.length > 0 && allSiblings.every((s) => s.isCompleted);

    return tx.step.update({
      where: { id: subStep.stepId },
      data: {
        isCompleted: allDone,
        completedAt: allDone ? now : null,
        completedById: allDone ? memberId : null,
        completedByName: allDone ? memberName : null,
        version: { increment: 1 },
      },
      include: { subSteps: { orderBy: { order: 'asc' } } },
    });
  });

  const act = await prisma.activity.create({
    data: {
      roomId,
      memberId,
      actorName: memberName,
      action: isCompleted ? 'SUBSTEP_COMPLETED' : 'SUBSTEP_REOPENED',
      targetTitle: subStep.title,
      summary: isCompleted
        ? `${memberName} completed "${subStep.title}"`
        : `${memberName} unchecked "${subStep.title}"`,
    },
  });

  return { step: toStepDTO(updatedStep), activity: toActivityDTO(act) };
}

export async function updateSubStep(
  roomId: string,
  subStepId: string,
  title: string,
): Promise<StepDTO> {
  const subStep = await prisma.subStep.findFirst({
    where: { id: subStepId, roomId },
  });
  if (!subStep) {
    throw new AppError(404, 'SUBSTEP_NOT_FOUND', 'Sub-step not found in this room.');
  }

  await prisma.subStep.update({
    where: { id: subStep.id },
    data: { title: title.trim() },
  });

  const step = await getStepOrThrow(roomId, subStep.stepId);
  return toStepDTO(step);
}

export async function deleteSubStep(
  roomId: string,
  memberId: string,
  memberName: string,
  subStepId: string,
): Promise<StepDTO> {
  const subStep = await prisma.subStep.findFirst({
    where: { id: subStepId, roomId },
  });
  if (!subStep) {
    throw new AppError(404, 'SUBSTEP_NOT_FOUND', 'Sub-step not found in this room.');
  }

  const now = new Date();
  const updatedStep = await prisma.$transaction(async (tx) => {
    await tx.subStep.delete({ where: { id: subStep.id } });

    const remaining = await tx.subStep.findMany({
      where: { stepId: subStep.stepId, roomId },
      orderBy: { order: 'asc' },
    });
    const allDone = remaining.length > 0 && remaining.every((s) => s.isCompleted);

    return tx.step.update({
      where: { id: subStep.stepId },
      data: {
        isCompleted: allDone,
        completedAt: allDone ? now : null,
        completedById: allDone ? memberId : null,
        completedByName: allDone ? memberName : null,
        version: { increment: 1 },
      },
      include: { subSteps: { orderBy: { order: 'asc' } } },
    });
  });

  return toStepDTO(updatedStep);
}
