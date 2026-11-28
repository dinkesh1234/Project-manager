import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import type { AttachmentDTO, ChatMessageDTO, MessageType } from '@task-manager/shared';
import { prisma } from '../prisma/client.js';
import { AppError } from '../middleware/errorHandler.js';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/markdown',
  'application/json',
]);

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

function toAttachmentDTO(att: {
  id: string;
  messageId: string;
  roomId: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}): AttachmentDTO {
  return {
    id: att.id,
    messageId: att.messageId,
    roomId: att.roomId,
    url: att.url,
    fileName: att.fileName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    createdAt: att.createdAt.toISOString(),
  };
}

function toChatMessageDTO(msg: {
  id: string;
  roomId: string;
  memberId: string | null;
  senderName: string;
  type: MessageType;
  content: string;
  codeLanguage: string | null;
  createdAt: Date;
  attachments: Array<{
    id: string;
    messageId: string;
    roomId: string;
    url: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    createdAt: Date;
  }>;
}): ChatMessageDTO {
  return {
    id: msg.id,
    roomId: msg.roomId,
    memberId: msg.memberId,
    senderName: msg.senderName,
    type: msg.type,
    content: msg.content,
    codeLanguage: msg.codeLanguage,
    createdAt: msg.createdAt.toISOString(),
    attachments: msg.attachments.map(toAttachmentDTO),
  };
}

export async function getChatHistory(
  roomId: string,
  cursor?: string,
  limit = 30,
): Promise<{ messages: ChatMessageDTO[]; nextCursor: string | null }> {
  const rows = await prisma.chatMessage.findMany({
    where: { roomId },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: { attachments: true },
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? page[page.length - 1]!.id : null;

  return {
    messages: page.reverse().map(toChatMessageDTO),
    nextCursor,
  };
}

export async function createChatMessage(
  roomId: string,
  memberId: string,
  memberName: string,
  input: {
    type: 'TEXT' | 'CODE';
    content: string;
    codeLanguage?: string | null;
  },
): Promise<ChatMessageDTO> {
  const created = await prisma.chatMessage.create({
    data: {
      roomId,
      memberId,
      senderName: memberName,
      type: input.type,
      content: input.content,
      codeLanguage: input.type === 'CODE' ? input.codeLanguage || 'plaintext' : null,
    },
    include: { attachments: true },
  });

  await prisma.room.update({
    where: { id: roomId },
    data: { lastActiveAt: new Date(), cleanupFlagged: false },
  });

  return toChatMessageDTO(created);
}

async function uploadBufferToCloudinary(
  buffer: Buffer,
  fileName: string,
): Promise<{ url: string; publicId: string }> {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'smart-group-task-manager',
        resource_type: 'auto',
        use_filename: true,
        public_id: `${crypto.randomUUID()}-${path.parse(fileName).name}`,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary upload failed.'));
          return;
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(buffer);
  });
}

async function saveBufferLocally(
  roomId: string,
  buffer: Buffer,
  fileName: string,
): Promise<{ url: string; publicId: string }> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueName = `${crypto.randomUUID()}-${safeName}`;
  const dir = path.resolve(process.cwd(), 'uploads', roomId);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, uniqueName), buffer);
  return {
    url: `/uploads/${roomId}/${uniqueName}`,
    publicId: `local:${roomId}/${uniqueName}`,
  };
}

export async function uploadChatAttachment(
  roomId: string,
  memberId: string,
  memberName: string,
  file: Express.Multer.File,
  caption?: string,
): Promise<ChatMessageDTO> {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new AppError(
      400,
      'INVALID_FILE_TYPE',
      'Unsupported file type. Allowed: images, PDF, ZIP, and text files.',
    );
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'File exceeds the 10 MB size limit.');
  }

  const uploaded = isCloudinaryConfigured()
    ? await uploadBufferToCloudinary(file.buffer, file.originalname)
    : await saveBufferLocally(roomId, file.buffer, file.originalname);

  const created = await prisma.chatMessage.create({
    data: {
      roomId,
      memberId,
      senderName: memberName,
      type: 'FILE',
      content: caption?.trim() || file.originalname,
      attachments: {
        create: {
          roomId,
          url: uploaded.url,
          publicId: uploaded.publicId,
          fileName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
        },
      },
    },
    include: { attachments: true },
  });

  return toChatMessageDTO(created);
}
