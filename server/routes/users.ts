import express from 'express';
import * as userController from '../controllers/userController';
import { authenticate, isAdmin } from '../middleware/auth';

const router = express.Router();

router.use(authenticate);

router.get('/', isAdmin, userController.getAllUsers);
router.get('/search', userController.searchUsers);
router.post('/', isAdmin, userController.createUser);
router.get('/:id', userController.getUserById);
router.put('/:id', userController.updateUser);
router.put('/:id/role', isAdmin, userController.updateUserRole);
router.delete('/:id', isAdmin, userController.deleteUser);

export default router;
