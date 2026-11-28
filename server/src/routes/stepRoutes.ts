import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  handleClaimStep,
  handleCreateStep,
  handleCreateSubStep,
  handleDeleteStep,
  handleDeleteSubStep,
  handleReorderSteps,
  handleToggleSubStep,
  handleUpdateStep,
  handleUpdateSubStep,
} from '../controllers/stepController.js';

export const stepRouter = Router();

stepRouter.use(requireAuth);

stepRouter.post('/', handleCreateStep);
stepRouter.put('/reorder', handleReorderSteps);
stepRouter.patch('/:stepId', handleUpdateStep);
stepRouter.delete('/:stepId', handleDeleteStep);
stepRouter.post('/:stepId/claim', handleClaimStep);

stepRouter.post('/:stepId/substeps', handleCreateSubStep);
stepRouter.patch('/substeps/:subStepId/toggle', handleToggleSubStep);
stepRouter.patch('/substeps/:subStepId', handleUpdateSubStep);
stepRouter.delete('/substeps/:subStepId', handleDeleteSubStep);
