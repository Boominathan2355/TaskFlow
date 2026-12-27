import express from 'express';
import * as projectController from '../controllers/projectController';
import { authenticate, isAdmin } from '../middleware/auth';

const router = express.Router();

router.use(authenticate);

router.get('/assignments/user/:userId', isAdmin, projectController.getUserProjects);
router.put('/assignments/user/:userId', isAdmin, projectController.updateUserProjects);

router.get('/', projectController.getAllProjects);
router.post('/', projectController.createProject);
router.get('/:id', projectController.getProjectById);
router.put('/:id', projectController.updateProject);
router.delete('/:id', projectController.deleteProject);
router.post('/:id/members', projectController.addProjectMember);
router.delete('/:id/members', projectController.removeProjectMember);

export default router;
