import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import type { AuthSessionResponse, MemberDTO, RoomDTO } from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { AppError } from '../middleware/errorHandler.js';
import { signGuestToken } from '../utils/jwt.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function generateRoomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }
  return code;
}

function toRoomDTO(room: {
  id: string;
  code: string;
  passwordHash: string | null;
  lastActiveAt: Date;
  cleanupFlagged: boolean;
  createdAt: Date;
}): RoomDTO {
  return {
    id: room.id,
    code: room.code,
    hasPassword: Boolean(room.passwordHash),
    lastActiveAt: room.lastActiveAt.toISOString(),
    cleanupFlagged: room.cleanupFlagged,
    createdAt: room.createdAt.toISOString(),
  };
}

export function toMemberDTO(member: {
  id: string;
  roomId: string;
  name: string;
  role: 'OWNER' | 'MEMBER';
  isOnline: boolean;
  lastSeenAt: Date;
  createdAt: Date;
}): MemberDTO {
  return {
    id: member.id,
    roomId: member.roomId,
    name: member.name,
    role: member.role,
    isOnline: member.isOnline,
    lastSeenAt: member.lastSeenAt.toISOString(),
    createdAt: member.createdAt.toISOString(),
  };
}

/**
 * Generates a unique member name in a room by appending " (2)", " (3)", etc. if needed.
 */
async function resolveUniqueName(roomId: string, desiredName: string): Promise<string> {
  const existing = await prisma.member.findMany({
    where: { roomId },
    select: { name: true },
  });
  const taken = new Set(existing.map((m) => m.name.toLowerCase()));

  if (!taken.has(desiredName.toLowerCase())) {
    return desiredName;
  }

  let suffix = 2;
  while (taken.has(`${desiredName} (${suffix})`.toLowerCase())) {
    suffix += 1;
  }
  return `${desiredName} (${suffix})`;
}

export async function createRoom(input: {
  name: string;
  password?: string;
  deviceToken?: string;
}): Promise<AuthSessionResponse> {
  const cleanName = input.name.trim();
  const deviceToken = input.deviceToken?.trim() || crypto.randomUUID();
  const passwordHash =
    input.password && input.password.trim().length > 0
      ? await bcrypt.hash(input.password.trim(), 10)
      : null;

  // Generate a collision-free room code
  let code = generateRoomCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await prisma.room.findUnique({ where: { code }, select: { id: true } });
    if (!existing) break;
    code = generateRoomCode();
  }

  const room = await prisma.room.create({
    data: {
      code,
      passwordHash,
      members: {
        create: {
          name: cleanName,
          deviceToken,
          role: 'OWNER',
          isOnline: true,
        },
      },
    },
    include: {
      members: true,
    },
  });

  const owner = room.members[0]!;
  await prisma.activity.create({
    data: {
      roomId: room.id,
      memberId: owner.id,
      actorName: owner.name,
      action: 'ROOM_CREATED',
      summary: `${owner.name} created room ${room.code}`,
    },
  });

  const token = signGuestToken({ memberId: owner.id, roomId: room.id });
  return {
    token,
    deviceToken,
    room: toRoomDTO(room),
    member: toMemberDTO(owner),
  };
}

export async function joinRoom(input: {
  name: string;
  code: string;
  password?: string;
  deviceToken?: string;
}): Promise<AuthSessionResponse> {
  const cleanName = input.name.trim();
  const cleanCode = input.code.trim().toUpperCase();
  const deviceToken = input.deviceToken?.trim() || crypto.randomUUID();

  const room = await prisma.room.findUnique({
    where: { code: cleanCode },
  });

  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', `No room found with code "${cleanCode}".`);
  }

  if (room.passwordHash) {
    const candidate = input.password?.trim() ?? '';
    if (!candidate) {
      throw new AppError(401, 'PASSWORD_REQUIRED', 'This room requires a password.');
    }
    const valid = await bcrypt.compare(candidate, room.passwordHash);
    if (!valid) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Incorrect room password.');
    }
  }

  // Update room activity timestamp
  const updatedRoom = await prisma.room.update({
    where: { id: room.id },
    data: { lastActiveAt: new Date(), cleanupFlagged: false },
  });

  // Restore identity if same deviceToken + same base name (case-insensitive)
  if (input.deviceToken) {
    const existingMember = await prisma.member.findFirst({
      where: {
        roomId: room.id,
        deviceToken: input.deviceToken.trim(),
      },
    });

    if (
      existingMember &&
      existingMember.name.toLowerCase().startsWith(cleanName.toLowerCase())
    ) {
      const restored = await prisma.member.update({
        where: { id: existingMember.id },
        data: { isOnline: true, lastSeenAt: new Date() },
      });
      const token = signGuestToken({ memberId: restored.id, roomId: room.id });
      return {
        token,
        deviceToken,
        room: toRoomDTO(updatedRoom),
        member: toMemberDTO(restored),
      };
    }
  }

  const finalName = await resolveUniqueName(room.id, cleanName);
  const member = await prisma.member.create({
    data: {
      roomId: room.id,
      name: finalName,
      deviceToken,
      role: 'MEMBER',
      isOnline: true,
    },
  });

  await prisma.activity.create({
    data: {
      roomId: room.id,
      memberId: member.id,
      actorName: member.name,
      action: 'MEMBER_JOINED',
      summary: `${member.name} joined the room`,
    },
  });

  const token = signGuestToken({ memberId: member.id, roomId: room.id });
  return {
    token,
    deviceToken,
    room: toRoomDTO(updatedRoom),
    member: toMemberDTO(member),
  };
}

export async function getRoomContext(roomId: string, memberId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      members: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Room no longer exists.');
  }

  const currentMember = room.members.find((m) => m.id === memberId);
  if (!currentMember) {
    throw new AppError(403, 'FORBIDDEN', 'Member does not belong to this room.');
  }

  return {
    room: toRoomDTO(room),
    member: toMemberDTO(currentMember),
    members: room.members.map(toMemberDTO),
  };
}

export async function removeMemberFromRoom(
  roomId: string,
  requesterName: string,
  targetMemberId: string,
): Promise<{ removedMemberId: string }> {
  const target = await prisma.member.findFirst({
    where: { id: targetMemberId, roomId },
  });

  if (!target) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member not found in this room.');
  }
  if (target.role === 'OWNER') {
    throw new AppError(400, 'CANNOT_REMOVE_OWNER', 'The room owner cannot be removed.');
  }

  await prisma.member.delete({ where: { id: target.id } });
  await prisma.activity.create({
    data: {
      roomId,
      actorName: requesterName,
      action: 'MEMBER_REMOVED',
      targetTitle: target.name,
      summary: `${requesterName} removed ${target.name} from the room`,
    },
  });

  return { removedMemberId: target.id };
}

export async function resetRoomData(roomId: string, ownerId: string, ownerName: string) {
  await prisma.$transaction([
    prisma.project.deleteMany({ where: { roomId } }),
    prisma.chatMessage.deleteMany({ where: { roomId } }),
    prisma.activity.deleteMany({ where: { roomId } }),
    prisma.room.update({
      where: { id: roomId },
      data: { lastActiveAt: new Date(), cleanupFlagged: false },
    }),
  ]);

  await prisma.activity.create({
    data: {
      roomId,
      memberId: ownerId,
      actorName: ownerName,
      action: 'ROOM_RESET',
      summary: `${ownerName} reset the room`,
    },
  });

  return { reset: true };
}

export async function flagInactiveRooms(): Promise<{ flaggedCount: number }> {
  const cutoff = new Date(Date.now() - NINETY_DAYS_MS);
  const result = await prisma.room.updateMany({
    where: {
      lastActiveAt: { lt: cutoff },
      cleanupFlagged: false,
    },
    data: { cleanupFlagged: true },
  });
  return { flaggedCount: result.count };
}
