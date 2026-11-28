import { Router } from 'express';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import {
  handleCreateRoom,
  handleFlagInactiveRooms,
  handleGetRoomMe,
  handleJoinRoom,
  handleRemoveMember,
  handleResetRoom,
} from '../controllers/roomController.js';

export const roomRouter = Router();

roomRouter.post('/create', handleCreateRoom);
roomRouter.post('/join', handleJoinRoom);
roomRouter.get('/me', requireAuth, handleGetRoomMe);
roomRouter.delete('/members/:memberId', requireAuth, requireOwner, handleRemoveMember);
roomRouter.post('/reset', requireAuth, requireOwner, handleResetRoom);
roomRouter.post('/cleanup-inactive', requireAuth, requireOwner, handleFlagInactiveRooms);
