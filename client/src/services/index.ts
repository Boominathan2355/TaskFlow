import { AxiosRequestConfig } from 'axios';
import api from './api';
import type {
  ActivityLogItem,
  NotificationItem,
  Project,
  StorageFile,
  Task,
  User,
  UserRole,
} from '../types';

export const authAPI = {
  signup: (data: { name: string; email: string; password: string }) =>
    api.post<{ token: string; user: User; message: string }>('/auth/signup', data),
  login: (data: { email: string; password: string }) =>
    api.post<{ token: string; user: User; message: string }>('/auth/login', data),
  getCurrentUser: () => api.get<{ user: User }>('/auth/me'),
  refreshToken: () => api.post<{ token: string }>('/auth/refresh'),
};

export const userAPI = {
  getAllUsers: () => api.get<{ users: User[] }>('/users'),
  getUserById: (id: string) => api.get<{ user: User }>(`/users/${id}`),
  updateUser: (id: string, data: Partial<User>) =>
    api.put<{ user: User; message: string }>(`/users/${id}`, data),
  updateUserRole: (id: string, role: UserRole) =>
    api.put<{ user: User; message: string }>(`/users/${id}/role`, { role }),
  deleteUser: (id: string) => api.delete<{ message: string }>(`/users/${id}`),
  createUser: (data: { name: string; email: string; password: string; role?: UserRole }) =>
    api.post<{ user: User; message: string }>('/users', data),
};

export const projectAPI = {
  getAllProjects: (config?: AxiosRequestConfig) =>
    api.get<{ projects: Project[] }>('/projects', config),
  getProjectById: (id: string) => api.get<{ project: Project }>(`/projects/${id}`),
  createProject: (data: Partial<Project>) =>
    api.post<{ project: Project; message: string }>('/projects', data),
  updateProject: (id: string, data: Partial<Project>) =>
    api.put<{ project: Project; message: string }>(`/projects/${id}`, data),
  deleteProject: (id: string) => api.delete<{ message: string }>(`/projects/${id}`),
  addMember: (projectId: string, userId: string, role: UserRole) =>
    api.post<{ project: Project; message: string }>(`/projects/${projectId}/members`, {
      userId,
      role,
    }),
  removeMember: (projectId: string, userId: string) =>
    api.delete<{ project: Project; message: string }>(`/projects/${projectId}/members`, {
      data: { userId },
    }),
  getUserProjects: (userId: string) =>
    api.get<{ projects: Pick<Project, '_id' | 'title'>[] }>(
      `/projects/assignments/user/${userId}`
    ),
  updateUserProjects: (userId: string, projectIds: string[]) =>
    api.put<{ message: string }>(`/projects/assignments/user/${userId}`, { projectIds }),
};

export const taskAPI = {
  getMyTasks: (config?: AxiosRequestConfig) => api.get<{ tasks: Task[] }>('/tasks/my-tasks', config),
  getProjectTasks: (projectId: string) =>
    api.get<{ tasks: Task[] }>(`/tasks/project/${projectId}`),
  getTaskById: (id: string) => api.get<{ task: Task }>(`/tasks/${id}`),
  createTask: (data: Record<string, unknown>) =>
    api.post<{ task: Task; message: string }>('/tasks', data),
  updateTask: (id: string, data: Record<string, unknown>) =>
    api.put<{ task: Task; message: string }>(`/tasks/${id}`, data),
  deleteTask: (id: string) => api.delete<{ message: string }>(`/tasks/${id}`),
  addComment: (taskId: string, text: string) =>
    api.post<{ task: Task; message: string }>(`/tasks/${taskId}/comments`, { text }),
  deleteComment: (taskId: string, commentId: string) =>
    api.delete<{ task: Task; message: string }>(`/tasks/${taskId}/comments/${commentId}`),
  addAttachment: (taskId: string, data: Record<string, unknown>) =>
    api.post<{ task: Task; message: string }>(`/tasks/${taskId}/attachments`, data),
  toggleVote: (taskId: string) => api.post<{ task: Task; message: string }>(`/tasks/${taskId}/vote`),
  toggleWatch: (taskId: string) =>
    api.post<{ task: Task; message: string }>(`/tasks/${taskId}/watch`),
  searchTasks: (query: string) =>
    api.get<{ tasks: Task[] }>('/tasks/utility/search', { params: { query } }),
};

export const notificationAPI = {
  getNotifications: (config?: AxiosRequestConfig) =>
    api.get<{ notifications: NotificationItem[] }>('/notifications', config),
  getUnreadCount: (config?: AxiosRequestConfig) =>
    api.get<{ unreadCount: number }>('/notifications/unread/count', config),
  markAsRead: (id: string) => api.put<{ message: string }>(`/notifications/${id}/read`),
  markAllAsRead: () => api.put<{ message: string }>('/notifications/read-all'),
  deleteNotification: (id: string) => api.delete<{ message: string }>(`/notifications/${id}`),
  clearAll: () => api.delete<{ message: string }>('/notifications'),
};

export const activityAPI = {
  getProjectActivity: (projectId: string) =>
    api.get<{ logs: ActivityLogItem[] }>(`/activity/project/${projectId}`),
  getTaskActivity: (taskId: string) =>
    api.get<{ logs: ActivityLogItem[] }>(`/activity/task/${taskId}`),
};

export const uploadAPI = {
  uploadFile: (formData: FormData) =>
    api.post<{ url: string; filename: string; mimetype: string }>('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }),
};

export const storageAPI = {
  getFiles: () =>
    api.get<{ files: StorageFile[]; stats: { totalFiles: number; totalSize: number } }>(
      '/upload/list'
    ),
  deleteFile: (filename: string) => api.delete<{ message: string }>(`/upload/${filename}`),
};

export interface TelegramBotInfo {
  id: number;
  name: string;
  username: string;
  first_name?: string;
  last_name?: string;
}

export const telegramAPI = {
  getStatus: () =>
    api.get<{ configured: boolean; connected: boolean; connectedAt: string | null }>(
      '/telegram/status'
    ),
  connect: () =>
    api.post<{ url: string; bot: TelegramBotInfo; expiresAt: string }>('/telegram/connect'),
  linkChat: (chatId: number) =>
    api.post<{ connected: boolean; connectedAt: string | null }>('/telegram/link-chat', {
      chatId,
    }),
  disconnect: () => api.delete<{ message: string; connected: boolean }>('/telegram/disconnect'),
  sendApproval: (data: {
    targetUserId?: string;
    message: string;
    taskId?: string;
    projectId?: string;
    acceptText?: string;
    declineText?: string;
    acceptStage?: string;
    declineStage?: string;
  }) => api.post<{ sent: boolean; expiresAt: string }>('/telegram/approval', data),
};
