import type {
  ActivityDTO,
  Priority,
  ProjectDTO,
  ProjectType,
  StepDTO,
  SubStepDTO,
  TrackDTO,
  TrackType,
} from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  generateAdditionalModuleSteps,
  generateProjectPlan,
} from '../planner/plannerEngine.js';
import {
  analyzeIdeaText,
  autoTagStepFeatures,
} from '../planner/ideaAnalyzer.js';
import { assignStepFlowStage } from '../planner/flowEngine.js';

export function toSubStepDTO(sub: {
  id: string;
  stepId: string;
  roomId: string;
  title: string;
  order: number;
  isCompleted: boolean;
  completedAt: Date | null;
  completedById: string | null;
  completedByName: string | null;
}): SubStepDTO {
  return {
    id: sub.id,
    stepId: sub.stepId,
    roomId: sub.roomId,
    title: sub.title,
    order: sub.order,
    isCompleted: sub.isCompleted,
    completedAt: sub.completedAt ? sub.completedAt.toISOString() : null,
    completedById: sub.completedById,
    completedByName: sub.completedByName,
  };
}

export function toStepDTO(step: {
  id: string;
  trackId: string;
  roomId: string;
  title: string;
  notes: string | null;
  priority: Priority;
  dueDate: Date | null;
  order: number;
  isCompleted: boolean;
  completedAt: Date | null;
  completedById: string | null;
  completedByName: string | null;
  claimedById: string | null;
  claimedByName: string | null;
  moduleKey: string | null;
  features: string[];
  flowStage: string | null;
  isStuck: boolean;
  stuckNote: string | null;
  version: number;
  subSteps: Array<{
    id: string;
    stepId: string;
    roomId: string;
    title: string;
    order: number;
    isCompleted: boolean;
    completedAt: Date | null;
    completedById: string | null;
    completedByName: string | null;
  }>;
}): StepDTO {
  return {
    id: step.id,
    trackId: step.trackId,
    roomId: step.roomId,
    title: step.title,
    notes: step.notes,
    priority: step.priority,
    dueDate: step.dueDate ? step.dueDate.toISOString() : null,
    order: step.order,
    isCompleted: step.isCompleted,
    completedAt: step.completedAt ? step.completedAt.toISOString() : null,
    completedById: step.completedById,
    completedByName: step.completedByName,
    claimedById: step.claimedById,
    claimedByName: step.claimedByName,
    moduleKey: step.moduleKey,
    features: step.features,
    flowStage: step.flowStage,
    isStuck: step.isStuck,
    stuckNote: step.stuckNote,
    version: step.version,
    subSteps: step.subSteps.map(toSubStepDTO),
  };
}

export function toActivityDTO(act: {
  id: string;
  roomId: string;
  memberId: string | null;
  actorName: string;
  action: string;
  targetTitle: string | null;
  summary: string;
  createdAt: Date;
}): ActivityDTO {
  return {
    id: act.id,
    roomId: act.roomId,
    memberId: act.memberId,
    actorName: act.actorName,
    action: act.action,
    targetTitle: act.targetTitle,
    summary: act.summary,
    createdAt: act.createdAt.toISOString(),
  };
}

export async function getProjectAndActivities(roomId: string): Promise<{
  project: ProjectDTO | null;
  activities: ActivityDTO[];
}> {
  const [project, activities] = await Promise.all([
    prisma.project.findUnique({
      where: { roomId },
      include: {
        tracks: {
          orderBy: { order: 'asc' },
          include: {
            steps: {
              orderBy: { order: 'asc' },
              include: {
                subSteps: {
                  orderBy: { order: 'asc' },
                },
              },
            },
          },
        },
      },
    }),
    prisma.activity.findMany({
      where: { roomId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  if (!project) {
    return {
      project: null,
      activities: activities.map(toActivityDTO),
    };
  }

  const tracks: TrackDTO[] = project.tracks.map((t) => ({
    id: t.id,
    projectId: t.projectId,
    roomId: t.roomId,
    type: t.type,
    title: t.title,
    order: t.order,
    steps: t.steps.map(toStepDTO),
  }));

  return {
    project: {
      id: project.id,
      roomId: project.roomId,
      title: project.title,
      idea: project.idea,
      projectType: project.projectType as ProjectType,
      detectedFeatures: project.detectedFeatures,
      modules: project.modules,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
      tracks,
    },
    activities: activities.map(toActivityDTO),
  };
}

export async function generateProjectForRoom(
  roomId: string,
  memberId: string,
  memberName: string,
  input: { title: string; idea: string; modules: string[] },
): Promise<ProjectDTO> {
  const existing = await prisma.project.findUnique({
    where: { roomId },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(
      409,
      'PROJECT_EXISTS',
      'A project already exists in this room. Use "Add Module" to expand it or Reset Room first.',
    );
  }

  const plan = generateProjectPlan({
    idea: input.idea,
    selectedModules: input.modules,
  });
  const analysis = analyzeIdeaText(input.idea);

  await prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        roomId,
        title: input.title.trim(),
        idea: input.idea.trim(),
        projectType: analysis.projectType,
        detectedFeatures: analysis.detectedFeatures,
        modules: plan.resolvedModules,
      },
    });

    for (const trackPlan of plan.tracks) {
      const track = await tx.track.create({
        data: {
          projectId: project.id,
          roomId,
          type: trackPlan.type,
          title: trackPlan.title,
          order: trackPlan.order,
        },
      });

      for (let sIdx = 0; sIdx < trackPlan.steps.length; sIdx += 1) {
        const s = trackPlan.steps[sIdx]!;
        const stepFeatures = autoTagStepFeatures(
          s.title,
          s.notes,
          s.moduleKey,
          analysis.detectedFeatures,
        );
        await tx.step.create({
          data: {
            trackId: track.id,
            roomId,
            title: s.title,
            notes: s.notes,
            priority: s.priority,
            moduleKey: s.moduleKey,
            features: stepFeatures,
            flowStage: assignStepFlowStage(s.title, trackPlan.type, s.moduleKey),
            order: sIdx,
            subSteps: {
              create: s.subSteps.map((subTitle, subIdx) => ({
                roomId,
                title: subTitle,
                order: subIdx,
              })),
            },
          },
        });
      }
    }

    await tx.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'PROJECT_CREATED',
        targetTitle: project.title,
        summary: `${memberName} generated plan "${project.title}"`,
      },
    });

    await tx.room.update({
      where: { id: roomId },
      data: { lastActiveAt: new Date(), cleanupFlagged: false },
    });
  });

  const { project } = await getProjectAndActivities(roomId);
  return project!;
}
export async function addModulesToProject(
  roomId: string,
  memberId: string,
  memberName: string,
  modulesToAdd: string[],
): Promise<ProjectDTO> {
  const existing = await prisma.project.findUnique({
    where: { roomId },
    include: {
      tracks: {
        include: {
          steps: {
            select: { moduleKey: true, order: true },
          },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Create a project plan first.');
  }

  const existingKeys = new Set<string>();
  for (const t of existing.tracks) {
    for (const s of t.steps) {
      if (s.moduleKey) existingKeys.add(s.moduleKey);
    }
  }

  const { newlyAddedModules, stepsByTrack } = generateAdditionalModuleSteps(
    existing.modules,
    existingKeys,
    modulesToAdd,
  );

  if (newlyAddedModules.length === 0) {
    const { project } = await getProjectAndActivities(roomId);
    return project!;
  }

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: existing.id },
      data: {
        modules: Array.from(new Set([...existing.modules, ...newlyAddedModules])),
      },
    });

    for (const track of existing.tracks) {
      const toCreate = stepsByTrack[track.type as TrackType] ?? [];
      const baseOrder = track.steps.reduce((max, s) => Math.max(max, s.order), -1) + 1;

      for (let i = 0; i < toCreate.length; i += 1) {
        const s = toCreate[i]!;
        await tx.step.create({
          data: {
            trackId: track.id,
            roomId,
            title: s.title,
            notes: s.notes,
            priority: s.priority,
            moduleKey: s.moduleKey,
            order: baseOrder + i,
            subSteps: {
              create: s.subSteps.map((subTitle, subIdx) => ({
                roomId,
                title: subTitle,
                order: subIdx,
              })),
            },
          },
        });
      }
    }

    await tx.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'MODULE_ADDED',
        targetTitle: newlyAddedModules.join(', '),
        summary: `${memberName} added module(s): ${newlyAddedModules.join(', ')}`,
      },
    });
  });

  const { project } = await getProjectAndActivities(roomId);
  return project!;
}
export async function importProjectJson(
  roomId: string,
  memberId: string,
  memberName: string,
  data: {
    title: string;
    idea: string;
    modules: string[];
    tracks: Array<{
      type: TrackType;
      title: string;
      order: number;
      steps: Array<{
        title: string;
        notes?: string | null;
        priority?: Priority;
        dueDate?: string | null;
        isCompleted?: boolean;
        moduleKey?: string | null;
        subSteps: Array<{
          title: string;
          isCompleted?: boolean;
        }>;
      }>;
    }>;
  },
): Promise<ProjectDTO> {
  await prisma.$transaction(async (tx) => {
    await tx.project.deleteMany({ where: { roomId } });

    const project = await tx.project.create({
      data: {
        roomId,
        title: data.title,
        idea: data.idea,
        modules: data.modules,
      },
    });

    for (const trackData of data.tracks) {
      const track = await tx.track.create({
        data: {
          projectId: project.id,
          roomId,
          type: trackData.type,
          title: trackData.title,
          order: trackData.order,
        },
      });

      for (let sIdx = 0; sIdx < trackData.steps.length; sIdx += 1) {
        const s = trackData.steps[sIdx]!;
        const subSteps = s.subSteps ?? [];
        const allSubDone = subSteps.length > 0 && subSteps.every((sub) => Boolean(sub.isCompleted));
        const stepDone = subSteps.length > 0 ? allSubDone : Boolean(s.isCompleted);

        await tx.step.create({
          data: {
            trackId: track.id,
            roomId,
            title: s.title,
            notes: s.notes ?? null,
            priority: s.priority ?? 'MEDIUM',
            dueDate: s.dueDate ? new Date(s.dueDate) : null,
            order: sIdx,
            isCompleted: stepDone,
            completedAt: stepDone ? new Date() : null,
            completedByName: stepDone ? memberName : null,
            moduleKey: s.moduleKey ?? null,
            subSteps: {
              create: subSteps.map((sub, subIdx) => ({
                roomId,
                title: sub.title,
                order: subIdx,
                isCompleted: Boolean(sub.isCompleted),
                completedAt: sub.isCompleted ? new Date() : null,
                completedByName: sub.isCompleted ? memberName : null,
              })),
            },
          },
        });
      }
    }

    await tx.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'PROJECT_IMPORTED',
        targetTitle: project.title,
        summary: `${memberName} imported project "${project.title}"`,
      },
    });
  });

  const { project } = await getProjectAndActivities(roomId);
  return project!;
}
export async function updateProjectIdea(
  roomId: string,
  memberId: string,
  memberName: string,
  input: { title?: string; idea: string },
): Promise<ProjectDTO> {
  const existing = await prisma.project.findUnique({
    where: { roomId },
    select: { id: true, title: true },
  });
  if (!existing) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Create a project plan first.');
  }

  const nextTitle = input.title?.trim() || existing.title;
  await prisma.$transaction([
    prisma.project.update({
      where: { id: existing.id },
      data: {
        title: nextTitle,
        idea: input.idea.trim(),
      },
    }),
    prisma.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'IDEA_UPDATED',
        targetTitle: nextTitle,
        summary: `${memberName} updated the project idea`,
      },
    }),
    prisma.room.update({
      where: { id: roomId },
      data: { lastActiveAt: new Date(), cleanupFlagged: false },
    }),
  ]);

  const { project } = await getProjectAndActivities(roomId);
  return project!;
}

export async function analyzeProjectIdea(
  roomId: string,
  memberId: string,
  memberName: string,
  input: { idea?: string; projectType?: ProjectType },
): Promise<{
  projectType: ProjectType;
  detectedFeatures: string[];
  project: ProjectDTO | null;
}> {
  const existing = await prisma.project.findUnique({
    where: { roomId },
    include: {
      tracks: {
        include: { steps: true },
      },
    },
  });

  const ideaText = input.idea?.trim() || existing?.idea || '';
  const result = analyzeIdeaText(ideaText, input.projectType);

  if (!existing) {
    return {
      projectType: result.projectType,
      detectedFeatures: result.detectedFeatures,
      project: null,
    };
  }

  await prisma.$transaction(async (tx) => {
    const mergedFeatures = Array.from(
      new Set([...existing.detectedFeatures, ...result.detectedFeatures]),
    );

    await tx.project.update({
      where: { id: existing.id },
      data: {
        projectType: result.projectType,
        detectedFeatures: mergedFeatures,
      },
    });

    // Auto-tag existing steps that don't have tags yet without touching progress
    for (const track of existing.tracks) {
      for (const step of track.steps) {
        if (step.features.length === 0) {
          const tags = autoTagStepFeatures(
            step.title,
            step.notes,
            step.moduleKey,
            mergedFeatures,
          );
          if (tags.length > 0) {
            await tx.step.update({
              where: { id: step.id },
              data: { features: tags },
            });
          }
        }
      }
    }

    await tx.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'IDEA_ANALYZED',
        summary: `${memberName} analyzed the idea (${result.detectedFeatures.length} features detected)`,
      },
    });
  });

  const { project } = await getProjectAndActivities(roomId);
  return {
    projectType: project!.projectType,
    detectedFeatures: project!.detectedFeatures,
    project,
  };
}

export async function updateProjectFeatures(
  roomId: string,
  memberId: string,
  memberName: string,
  input: {
    projectType?: ProjectType;
    detectedFeatures: string[];
    renameMap?: Record<string, string>;
  },
): Promise<ProjectDTO> {
  const existing = await prisma.project.findUnique({
    where: { roomId },
    include: { tracks: { include: { steps: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Create a project plan first.');
  }

  const cleanFeatures = Array.from(
    new Set(input.detectedFeatures.map((f) => f.trim()).filter(Boolean)),
  );
  const featureSet = new Set(cleanFeatures);
  const renameMap = input.renameMap ?? {};

  await prisma.$transaction(async (tx) => {
    await tx.project.update({
      where: { id: existing.id },
      data: {
        ...(input.projectType ? { projectType: input.projectType } : {}),
        detectedFeatures: cleanFeatures,
      },
    });

    // Update step feature tags cleanly (rename or prune removed tags) without touching progress
    for (const track of existing.tracks) {
      for (const step of track.steps) {
        if (step.features.length === 0) continue;
        const nextTags = Array.from(
          new Set(
            step.features
              .map((tag) => renameMap[tag] ?? tag)
              .filter((tag) => featureSet.has(tag)),
          ),
        );
        if (JSON.stringify(nextTags) !== JSON.stringify(step.features)) {
          await tx.step.update({
            where: { id: step.id },
            data: { features: nextTags },
          });
        }
      }
    }

    await tx.activity.create({
      data: {
        roomId,
        memberId,
        actorName: memberName,
        action: 'FEATURES_UPDATED',
        summary: `${memberName} updated project features (${cleanFeatures.length})`,
      },
    });
  });

  const { project } = await getProjectAndActivities(roomId);
  return project!;
}
