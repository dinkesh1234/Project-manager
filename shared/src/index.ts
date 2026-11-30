// Shared domain types and constants used by both /client and /server.
// Keeping these in one place prevents data shape mismatches and avoids `any`.

export type MemberRole = 'OWNER' | 'MEMBER';
export type TrackType = 'FRONTEND' | 'BACKEND' | 'AI_FEATURES';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type MessageType = 'TEXT' | 'CODE' | 'FILE';

export const PROJECT_TYPES = [
  'school',
  'business',
  'travel',
  'e-commerce',
  'health',
  'other',
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];

export const FLOW_STAGE_IDS = [
  'Setup',
  'Database',
  'Backend',
  'Frontend',
  'Features',
  'Testing',
  'Deploy',
] as const;

export type FlowStageId = (typeof FLOW_STAGE_IDS)[number];

export const MAX_IDEA_LENGTH = 1_000_000;
export const IDEA_WARN_LENGTH = 900_000;

export const MODULE_CHIPS = [
  'Login',
  'Database',
  'Chat',
  'Payments',
  'Maps',
  'Notifications',
  'Dashboard',
  'File Upload',
  'Search',
  'AI/ML',
  'Admin Panel',
  'Analytics',
] as const;

export type ModuleChip = (typeof MODULE_CHIPS)[number];

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface RoomDTO {
  id: string;
  code: string;
  hasPassword: boolean;
  lastActiveAt: string;
  cleanupFlagged: boolean;
  createdAt: string;
}

export interface MemberDTO {
  id: string;
  roomId: string;
  name: string;
  role: MemberRole;
  isOnline: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface SubStepDTO {
  id: string;
  stepId: string;
  roomId: string;
  title: string;
  order: number;
  isCompleted: boolean;
  completedAt: string | null;
  completedById: string | null;
  completedByName: string | null;
}

export interface StepDTO {
  id: string;
  trackId: string;
  roomId: string;
  title: string;
  notes: string | null;
  priority: Priority;
  dueDate: string | null;
  order: number;
  isCompleted: boolean;
  completedAt: string | null;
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
  subSteps: SubStepDTO[];
}

export interface TrackDTO {
  id: string;
  projectId: string;
  roomId: string;
  type: TrackType;
  title: string;
  order: number;
  steps: StepDTO[];
}

export interface ProjectDTO {
  id: string;
  roomId: string;
  title: string;
  idea: string;
  projectType: ProjectType;
  detectedFeatures: string[];
  modules: string[];
  createdAt: string;
  updatedAt: string;
  tracks: TrackDTO[];
}

export interface FeatureProgress {
  name: string;
  percent: number;
  completedSubSteps: number;
  totalSubSteps: number;
  taskCount: number;
}

export interface AttachmentDTO {
  id: string;
  messageId: string;
  roomId: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ChatMessageDTO {
  id: string;
  roomId: string;
  memberId: string | null;
  senderName: string;
  type: MessageType;
  content: string;
  codeLanguage: string | null;
  createdAt: string;
  attachments: AttachmentDTO[];
}

export interface ActivityDTO {
  id: string;
  roomId: string;
  memberId: string | null;
  actorName: string;
  action: string;
  targetTitle: string | null;
  summary: string;
  createdAt: string;
}

export interface ProgressSummary {
  overallPercent: number;
  completedSubSteps: number;
  totalSubSteps: number;
  tracks: Record<
    string,
    {
      trackId: string;
      type: TrackType;
      title: string;
      percent: number;
      completedSubSteps: number;
      totalSubSteps: number;
    }
  >;
}

export interface AuthSessionResponse {
  token: string;
  deviceToken: string;
  room: RoomDTO;
  member: MemberDTO;
}

// Socket.IO event payloads
export interface TypingPayload {
  memberId: string;
  memberName: string;
  isTyping: boolean;
}

export interface SubStepToggledEvent {
  step: StepDTO;
}

export * from './helpers.js';
