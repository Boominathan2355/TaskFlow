export type UserRole = 'Admin' | 'Member' | 'Viewer';

export interface User {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectMember {
  user: User;
  role: UserRole;
}

export type ProjectStatus = 'Active' | 'Archived' | 'Completed';

export interface Project {
  _id: string;
  title: string;
  description?: string;
  color?: string;
  owner: User | string;
  members: ProjectMember[];
  workflowStages: string[];
  status: ProjectStatus;
  keyPrefix?: string;
  taskCounter?: number;
  tasks?: Task[];
  createdAt?: string;
  updatedAt?: string;
}

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TaskType =
  | 'Task'
  | 'Story'
  | 'Bug'
  | 'Change Request'
  | 'Epic'
  | 'Hotfix'
  | 'Maintenance'
  | 'Improvement';

export interface TaskAttachment {
  _id?: string;
  filename: string;
  url: string;
  mimeType?: string;
  size?: number;
  uploadedBy?: User | string;
  uploadedAt?: string;
}

export interface TaskComment {
  _id: string;
  text: string;
  author: User;
  createdAt: string;
}

export interface Task {
  _id: string;
  title: string;
  description?: string;
  project: Project | string;
  stage: string;
  priority: TaskPriority;
  dueDate?: string | null;
  assignedTo: User[];
  attachments?: TaskAttachment[];
  comments?: TaskComment[];
  createdBy: User;
  type?: TaskType;
  votes?: string[];
  watchers?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface NotificationItem {
  _id: string;
  recipient: string;
  type: 'task_assigned' | 'task_updated' | 'comment_added' | 'project_invite' | 'mention';
  title: string;
  message: string;
  link?: string;
  relatedTask?: { _id: string; title: string } | string;
  relatedProject?: { _id: string; title: string } | string;
  read: boolean;
  readAt?: string;
  createdAt: string;
}

export interface ActivityLogItem {
  _id: string;
  project: string;
  task?: { _id: string; title: string } | string;
  user: User;
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface StorageFile {
  filename: string;
  size: number;
  createdAt: string;
  mimetype: string;
  url: string;
}
