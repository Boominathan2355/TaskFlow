import express, { Request, Response } from 'express';
import * as storageController from '../controllers/storageController';
import { authenticate, isAdmin } from '../middleware/auth';
import { imageUpload } from '../middleware/upload';

const router = express.Router();

// Authenticated image upload
router.post('/', authenticate, imageUpload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({
      message: 'File uploaded successfully',
      url: fileUrl,
      filename: req.file.filename,
      mimetype: req.file.mimetype,
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Server error during upload' });
  }
});

// Admin Storage Management Routes
router.get('/list', authenticate, isAdmin, storageController.getFiles);
router.delete('/:filename', authenticate, isAdmin, storageController.deleteFile);

export default router;
