import { Router } from 'express';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import {
  handleAddModules,
  handleExportProject,
  handleGenerateProject,
  handleGetProject,
  handleImportProject,
  handleUpdateProjectIdea,
} from '../controllers/projectController.js';

export const projectRouter = Router();

projectRouter.use(requireAuth);

projectRouter.get('/', handleGetProject);
projectRouter.post('/generate', handleGenerateProject);
projectRouter.patch('/idea', handleUpdateProjectIdea);
projectRouter.post('/modules', handleAddModules);
projectRouter.get('/export', handleExportProject);
projectRouter.post('/import', requireOwner, handleImportProject);
