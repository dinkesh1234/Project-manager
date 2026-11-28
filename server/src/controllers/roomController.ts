import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  createRoom,
  flagInactiveRooms,
  getRoomContext,
  joinRoom,
  removeMemberFromRoom,
  resetRoomData,
} from '../services/roomService.js';
import { emitToRoom } from '../sockets/socketServer.js';

const createRoomSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40, 'Name is too long'),
  password: z.string().max(100).optional(),
  deviceToken: z.string().max(100).optional(),
});

const joinRoomSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(40, 'Name is too long'),
  code: z.string().trim().min(4, 'Room code is required').max(12),
  password: z.string().max(100).optional(),
  deviceToken: z.string().max(100).optional(),
});

export async function handleCreateRoom(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = createRoomSchema.parse(req.body);
    const result = await createRoom(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleJoinRoom(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = joinRoomSchema.parse(req.body);
    const result = await joinRoom(parsed);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetRoomMe(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId } = req.auth!;
    const context = await getRoomContext(roomId, memberId);
    res.json(context);
  } catch (err) {
    next(err);
  }
}

export async function handleRemoveMember(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberName } = req.auth!;
    const memberId = String(req.params.memberId);
    const result = await removeMemberFromRoom(roomId, memberName, memberId);
    emitToRoom(roomId, 'member:removed', result);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleResetRoom(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const result = await resetRoomData(roomId, memberId, memberName);
    emitToRoom(roomId, 'room:reset', {});
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleFlagInactiveRooms(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await flagInactiveRooms();
    res.json(result);
  } catch (err) {
    next(err);
  }
}
