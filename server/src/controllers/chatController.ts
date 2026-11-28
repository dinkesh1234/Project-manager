import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import {
  createChatMessage,
  getChatHistory,
  uploadChatAttachment,
} from '../services/chatService.js';
import { emitToRoom } from '../sockets/socketServer.js';

const sendMessageSchema = z.object({
  type: z.enum(['TEXT', 'CODE']).default('TEXT'),
  content: z.string().trim().min(1, 'Message cannot be empty').max(10000),
  codeLanguage: z.string().max(40).nullable().optional(),
});

export async function handleGetChatHistory(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId } = req.auth!;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const data = await getChatHistory(roomId, cursor);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function handleSendMessage(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    const parsed = sendMessageSchema.parse(req.body);
    const message = await createChatMessage(roomId, memberId, memberName, parsed);
    emitToRoom(roomId, 'chat:message', message);
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}

export async function handleUploadChatFile(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { roomId, memberId, memberName } = req.auth!;
    if (!req.file) {
      throw new AppError(400, 'NO_FILE', 'Please select a file to upload.');
    }
    const caption = typeof req.body?.caption === 'string' ? req.body.caption : undefined;
    const message = await uploadChatAttachment(
      roomId,
      memberId,
      memberName,
      req.file,
      caption,
    );
    emitToRoom(roomId, 'chat:message', message);
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}
