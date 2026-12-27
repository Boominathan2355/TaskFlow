import express from 'express';
import * as activityController from '../controllers/activityController';
import { authenticate } from '../middleware/auth';

const router = express.Router();

router.use(authenticate);

router.get('/project/:projectId', activityController.getProjectActivityLogs);
router.get('/task/:taskId', activityController.getTaskActivityLogs);

export default router;
