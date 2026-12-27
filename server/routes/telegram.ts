import express from 'express';
import * as telegramController from '../controllers/telegramController';
import { authenticate } from '../middleware/auth';

const router = express.Router();

router.use(authenticate);

router.get('/status', telegramController.getStatus);
router.post('/connect', telegramController.createConnectLink);
router.post('/link-chat', telegramController.linkChatId);
router.delete('/disconnect', telegramController.disconnect);
router.post('/approval', telegramController.sendApprovalRequest);

export default router;
