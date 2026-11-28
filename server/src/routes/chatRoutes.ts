import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.js';
import { MAX_FILE_SIZE_BYTES } from '../services/chatService.js';
import {
  handleGetChatHistory,
  handleSendMessage,
  handleUploadChatFile,
} from '../controllers/chatController.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

export const chatRouter = Router();

chatRouter.use(requireAuth);

chatRouter.get('/', handleGetChatHistory);
chatRouter.post('/', handleSendMessage);
chatRouter.post('/upload', upload.single('file'), handleUploadChatFile);
