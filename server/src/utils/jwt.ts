import jwt from 'jsonwebtoken';
import { AppError } from '../middleware/errorHandler.js';

export interface GuestJwtPayload {
  memberId: string;
  roomId: string;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 8) {
    throw new Error('JWT_SECRET environment variable must be set (min 8 chars).');
  }
  return secret;
}

/**
 * Signs a guest session JWT containing memberId and roomId.
 */
export function signGuestToken(payload: GuestJwtPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '30d' });
}

/**
 * Verifies a guest JWT and returns its memberId and roomId.
 */
export function verifyGuestToken(token: string): GuestJwtPayload {
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.memberId !== 'string' ||
      typeof decoded.roomId !== 'string'
    ) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid session token.');
    }
    return {
      memberId: decoded.memberId,
      roomId: decoded.roomId,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'UNAUTHORIZED', 'Session expired or invalid. Please rejoin the room.');
  }
}
