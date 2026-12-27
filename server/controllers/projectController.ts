import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Project, { ProjectStatus } from '../models/Project';
import ActivityLog, { ActivityAction } from '../models/ActivityLog';
import User, { UserRole } from '../models/User';

const createActivityLog = async (
  project: mongoose.Types.ObjectId,
  user: mongoose.Types.ObjectId,
  action: ActivityAction,
  description: string,
  metadata: Record<string, unknown> = {}
): Promise<void> => {
  try {
    await ActivityLog.create({
      project,
      user,
      action,
      description,
      metadata,
    });
  } catch (error) {
    console.error('Error creating activity log:', error);
  }
};

export const getAllProjects = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const isAdmin = req.user!.role === 'Admin';

    const query = isAdmin
      ? { status: 'Active' }
      : {
          status: 'Active',
          $or: [{ owner: userId }, { 'members.user': userId }],
        };

    const projects = await Project.find(query)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar')
      .populate('tasks')
      .sort({ createdAt: -1 });

    res.json({ projects });
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getProjectById = async (req: Request, res: Response): Promise<void> => {
  try {
    const project = await Project.findById(req.params.id)
      .populate('owner', 'name email avatar')
      .populate('members.user', 'name email avatar');

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const userId = req.user!._id.toString();
    const isOwner = project.owner._id.toString() === userId;
    const isMember = project.members.some((m) => m.user._id.toString() === userId);
    const isGlobalAdmin = req.user!.role === 'Admin';

    if (!isOwner && !isMember && !isGlobalAdmin) {
      res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
      return;
    }

    if (project.status !== 'Active' && !isOwner && !isGlobalAdmin) {
      res.status(403).json({ error: 'Access denied. This project is not active.' });
      return;
    }

    res.json({ project });
  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const createProject = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.user!.role === 'Viewer') {
      res.status(403).json({ error: 'Access denied. Viewers cannot create projects.' });
      return;
    }

    const { title, description, color, workflowStages } = req.body as {
      title?: string;
      description?: string;
      color?: string;
      workflowStages?: string[];
    };

    if (!title) {
      res.status(400).json({ error: 'Project title is required' });
      return;
    }

    const project = new Project({
      title,
      description: description || '',
      color: color || '#3B82F6',
      owner: req.user!._id,
      workflowStages: workflowStages || ['Backlog', 'In Progress', 'Review', 'Done'],
      members: [
        {
          user: req.user!._id,
          role: 'Admin',
        },
      ],
    });

    await project.save();
    await project.populate('owner', 'name email avatar');
    await project.populate('members.user', 'name email avatar');

    await createActivityLog(
      project._id,
      req.user!._id,
      'project_created',
      `${req.user!.name} created the project`
    );

    const io = req.app.get('io');
    io?.emit('project_created', { project });
    io?.emit('dashboard_update');

    res.status(201).json({
      message: 'Project created successfully',
      project,
    });
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const updateProject = async (req: Request, res: Response): Promise<void> => {
  try {
    const { title, description, color, workflowStages, status } = req.body as {
      title?: string;
      description?: string;
      color?: string;
      workflowStages?: string[];
      status?: ProjectStatus;
    };
    const projectId = req.params.id;

    const project = await Project.findById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const userId = req.user!._id.toString();
    const isOwner = project.owner.toString() === userId;
    const adminMember = project.members.find(
      (m) => m.user.toString() === userId && m.role === 'Admin'
    );

    if (!isOwner && !adminMember && req.user!.role !== 'Admin') {
      res.status(403).json({ error: 'Access denied. Admin privileges required.' });
      return;
    }

    if (title) project.title = title;
    if (description !== undefined) project.description = description;
    if (color) project.color = color;
    if (workflowStages) project.workflowStages = workflowStages;
    if (status) project.status = status;

    await project.save();
    await project.populate('owner', 'name email avatar');
    await project.populate('members.user', 'name email avatar');

    await createActivityLog(
      project._id,
      req.user!._id,
      'project_updated',
      `${req.user!.name} updated the project`
    );

    const io = req.app.get('io');
    io?.emit('project_updated', { project });
    io?.emit('dashboard_update');

    res.json({
      message: 'Project updated successfully',
      project,
    });
  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const deleteProject = async (req: Request, res: Response): Promise<void> => {
  try {
    const projectId = req.params.id;
    const project = await Project.findById(projectId);

    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (project.owner.toString() !== req.user!._id.toString() && req.user!.role !== 'Admin') {
      res.status(403).json({ error: 'Access denied. Only owner can delete project.' });
      return;
    }

    await Project.findByIdAndDelete(projectId);

    const io = req.app.get('io');
    io?.emit('project_deleted', { projectId });
    io?.emit('dashboard_update');

    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const addProjectMember = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, role } = req.body as { userId?: string; role?: UserRole };
    const projectId = req.params.id;

    if (!userId) {
      res.status(400).json({ error: 'User ID is required' });
      return;
    }

    const project = await Project.findById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const requesterId = req.user!._id.toString();
    const isOwner = project.owner.toString() === requesterId;
    const adminMember = project.members.find(
      (m) => m.user.toString() === requesterId && m.role === 'Admin'
    );
    const isGlobalAdmin = req.user!.role === 'Admin';

    if (!isOwner && !adminMember && !isGlobalAdmin) {
      res.status(403).json({ error: 'Access denied. Admin privileges required.' });
      return;
    }

    const targetRole: UserRole = role || 'Member';
    if (!['Admin', 'Member', 'Viewer'].includes(targetRole)) {
      res.status(400).json({ error: 'Invalid project role.' });
      return;
    }

    const existingMember = project.members.find((m) => m.user.toString() === userId);
    if (existingMember) {
      res.status(400).json({ error: 'User is already a member' });
      return;
    }

    project.members.push({
      user: new mongoose.Types.ObjectId(userId),
      role: targetRole,
    });

    await project.save();
    await project.populate('members.user', 'name email avatar');

    const newMember = await User.findById(userId);
    await createActivityLog(
      project._id,
      req.user!._id,
      'member_added',
      `${req.user!.name} added ${newMember?.name || 'a user'} to the project`
    );

    res.json({
      message: 'Member added successfully',
      project,
    });
  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const removeProjectMember = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.body as { userId?: string };
    const projectId = req.params.id;

    const project = await Project.findById(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const requesterId = req.user!._id.toString();
    const isOwner = project.owner.toString() === requesterId;
    const adminMember = project.members.find(
      (m) => m.user.toString() === requesterId && m.role === 'Admin'
    );

    if (!isOwner && !adminMember && req.user!.role !== 'Admin') {
      res.status(403).json({ error: 'Access denied. Admin privileges required.' });
      return;
    }

    if (userId === project.owner.toString()) {
      res.status(400).json({ error: 'Cannot remove project owner' });
      return;
    }

    project.members = project.members.filter((m) => m.user.toString() !== userId);
    await project.save();

    res.json({
      message: 'Member removed successfully',
      project,
    });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const getUserProjects = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const projects = await Project.find({
      $or: [{ owner: userId }, { 'members.user': userId }],
    }).select('title _id');

    res.json({ projects });
  } catch (error) {
    console.error('Get user projects error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};

export const updateUserProjects = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { projectIds } = req.body as { projectIds?: string[] };

    await Project.updateMany(
      { 'members.user': userId, owner: { $ne: userId } },
      { $pull: { members: { user: userId } } }
    );

    if (projectIds && projectIds.length > 0) {
      await Project.updateMany(
        { _id: { $in: projectIds }, owner: { $ne: userId } },
        { $addToSet: { members: { user: userId, role: 'Member' } } }
      );
    }

    req.app.get('io')?.emit('dashboard_update');
    res.json({ message: 'Project assignments updated successfully' });
  } catch (error) {
    console.error('Update user projects error:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
