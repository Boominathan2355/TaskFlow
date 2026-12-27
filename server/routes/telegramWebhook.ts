import express from 'express';
import * as telegramController from '../controllers/telegramController';

const router = express.Router();

router.use(telegramController.verifyBotApiKey);

router.post('/register', telegramController.webhookRegister);
router.post('/decision', telegramController.webhookDecision);

export default router;
