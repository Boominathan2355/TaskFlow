import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const stat = promisify(fs.stat);
const readdir = promisify(fs.readdir);
const unlink = promisify(fs.unlink);

const UPLOADS_DIR = path.resolve(__dirname, '..', 'uploads');

function getMimetype(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const mimetypes: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.txt': 'text/plain',
  };
  return mimetypes[ext] || 'application/octet-stream';
}

export const getFiles = async (_req: Request, res: Response): Promise<void> => {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      res.json({ files: [], stats: { totalFiles: 0, totalSize: 0 } });
      return;
    }

    const files = await readdir(UPLOADS_DIR);
    const fileDetails = await Promise.all(
      files.map(async (filename) => {
        const filePath = path.join(UPLOADS_DIR, filename);
        const fileStat = await stat(filePath);

        return {
          filename,
          size: fileStat.size,
          createdAt: fileStat.birthtime,
          mimetype: getMimetype(filename),
          url: `/uploads/${filename}`,
        };
      })
    );

    fileDetails.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const totalSize = fileDetails.reduce((acc, file) => acc + file.size, 0);

    res.json({
      files: fileDetails,
      stats: {
        totalFiles: fileDetails.length,
        totalSize,
      },
    });
  } catch (error) {
    console.error('Get storage files error:', error);
    res.status(500).json({ error: 'Failed to retrieve files' });
  }
};

export const deleteFile = async (req: Request, res: Response): Promise<void> => {
  try {
    const filename = String(req.params.filename || '');
    if (!filename || path.basename(filename) !== filename) {
      res.status(403).json({ error: 'Permission denied' });
      return;
    }

    const resolvedPath = path.resolve(UPLOADS_DIR, filename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Permission denied' });
      return;
    }

    if (!fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    await unlink(resolvedPath);
    res.json({ message: 'File deleted successfully' });
  } catch (error) {
    console.error('Delete file error:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
};
