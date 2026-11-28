import type { NextFunction, Request, Response } from 'express';
import type { MemberRole } from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { verifyGuestToken } from '../utils/jwt.js';
import { AppError } from './errorHandler.js';

export interface AuthContext {
  memberId: string;
  roomId: string;
  role: MemberRole;
  memberName: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Verifies the Bearer JWT and confirms the member still belongs to that room.
 */
export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing authorization token.');
    }

    const token = header.slice('Bearer '.length).trim();
    const payload = verifyGuestToken(token);

    const member = await prisma.member.findFirst({
      where: {
        id: payload.memberId,
        roomId: payload.roomId,
      },
      select: {
        id: true,
        roomId: true,
        name: true,
        role: true,
      },
    });

    if (!member) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'You are no longer a member of this room.',
      );
    }

    req.auth = {
      memberId: member.id,
      roomId: member.roomId,
      role: member.role,
      memberName: member.name,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Ensures the authenticated member is the Room Owner.
 */
export function requireOwner(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    return;
  }
  if (req.auth.role !== 'OWNER') {
    next(new AppError(403, 'OWNER_ONLY', 'Only the room owner can perform this action.'));
    return;
  }
  next();
}
