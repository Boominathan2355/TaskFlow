import express from 'express';
import * as taskController from '../controllers/taskController';
import { authenticate } from '../middleware/auth';

const router = express.Router();

router.use(authenticate);

router.get('/utility/search', taskController.searchTasks);
router.get('/my-tasks', taskController.getMyTasks);
router.get('/project/:projectId', taskController.getProjectTasks);
router.get('/:id', taskController.getTaskById);
router.post('/', taskController.createTask);
router.put('/:id', taskController.updateTask);
router.delete('/:id', taskController.deleteTask);
router.post('/:id/comments', taskController.addComment);
router.delete('/:taskId/comments/:commentId', taskController.deleteComment);
router.post('/:id/attachments', taskController.addAttachment);
router.post('/:id/vote', taskController.toggleVote);
router.post('/:id/watch', taskController.toggleWatch);

export default router;
