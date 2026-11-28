import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { TypingPayload } from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { toMemberDTO } from '../services/roomService.js';
import { verifyGuestToken } from '../utils/jwt.js';

interface SocketAuthData {
  memberId: string;
  roomId: string;
  memberName: string;
}

let ioInstance: SocketIOServer | null = null;

export function getRoomChannel(roomId: string): string {
  return `room:${roomId}`;
}

export function emitToRoom(roomId: string, event: string, payload: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(getRoomChannel(roomId)).emit(event, payload);
}

export function initSocketServer(
  httpServer: HttpServer,
  allowedOrigins: string[],
): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 5 * 1024 * 1024,
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === 'string'
          ? socket.handshake.auth.token
          : undefined;
      const headerToken =
        typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice('Bearer '.length).trim()
          : undefined;

      const token = authToken || headerToken;
      if (!token) {
        next(new Error('UNAUTHORIZED'));
        return;
      }

      const payload = verifyGuestToken(token);
      const member = await prisma.member.findFirst({
        where: { id: payload.memberId, roomId: payload.roomId },
        select: { id: true, roomId: true, name: true },
      });

      if (!member) {
        next(new Error('FORBIDDEN'));
        return;
      }

      (socket.data as SocketAuthData) = {
        memberId: member.id,
        roomId: member.roomId,
        memberName: member.name,
      };
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', async (socket: Socket) => {
    const data = socket.data as SocketAuthData;
    const channel = getRoomChannel(data.roomId);
    await socket.join(channel);

    try {
      const member = await prisma.member.update({
        where: { id: data.memberId },
        data: { isOnline: true, lastSeenAt: new Date() },
      });
      io.to(channel).emit('member:joined', { member: toMemberDTO(member) });
    } catch {
      // Member may have been removed concurrently
    }

    socket.on('typing', (payload: { isTyping?: boolean }) => {
      const typingEvent: TypingPayload = {
        memberId: data.memberId,
        memberName: data.memberName,
        isTyping: Boolean(payload?.isTyping),
      };
      socket.to(channel).emit('typing', typingEvent);
    });

    socket.on('disconnect', async () => {
      try {
        const socketsInRoom = await io.in(channel).fetchSockets();
        const stillConnected = socketsInRoom.some(
          (s) => (s.data as SocketAuthData).memberId === data.memberId,
        );
        if (!stillConnected) {
          await prisma.member.updateMany({
            where: { id: data.memberId, roomId: data.roomId },
            data: { isOnline: false, lastSeenAt: new Date() },
          });
          io.to(channel).emit('member:left', { memberId: data.memberId });
        }
      } catch {
        // Ignore cleanup errors on disconnect
      }
    });
  });

  ioInstance = io;
  return io;
}
