import { Request, Response } from 'express';
import ActivityLog from '../models/ActivityLog';
import Project from '../models/Project';

export const getProjectActivityLogs = async (req: Request, res: Response): Promise<void> => {
  try {
    const { projectId } = req.params;
    const project = await Project.findById(projectId);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const userId = req.user!._id.toString();
    const hasAccess =
      req.user!.role === 'Admin' ||
      project.owner.toString() === userId ||
      project.members.some((m) => m.user.toString() === userId);

    if (!hasAccess) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const logs = await ActivityLog.find({ project: projectId })
      .populate('user', 'name email avatar')
      .populate('task', 'title')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ logs });
  } catch (error) {
    console.error('Get activity logs error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getTaskActivityLogs = async (req: Request, res: Response): Promise<void> => {
  try {
    const { taskId } = req.params;

    const logs = await ActivityLog.find({ task: taskId })
      .populate('user', 'name email avatar')
      .sort({ createdAt: -1 });

    res.json({ logs });
  } catch (error) {
    console.error('Get task activity logs error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
