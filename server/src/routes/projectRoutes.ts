import { Router } from 'express';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import {
  handleAddModules,
  handleAnalyzeIdea,
  handleExportProject,
  handleGenerateProject,
  handleGetFlow,
  handleGetProject,
  handleImportProject,
  handleUpdateFeatures,
  handleUpdateProjectIdea,
} from '../controllers/projectController.js';

export const projectRouter = Router();

projectRouter.use(requireAuth);

projectRouter.get('/', handleGetProject);
projectRouter.get('/flow', handleGetFlow);
projectRouter.post('/generate', handleGenerateProject);
projectRouter.post('/analyze', handleAnalyzeIdea);
projectRouter.patch('/features', handleUpdateFeatures);
projectRouter.patch('/idea', handleUpdateProjectIdea);
projectRouter.post('/modules', handleAddModules);
projectRouter.get('/export', handleExportProject);
projectRouter.post('/import', requireOwner, handleImportProject);
