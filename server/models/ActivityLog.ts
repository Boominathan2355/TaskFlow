import mongoose, { Document, Model } from 'mongoose';

export type ActivityAction =
  | 'project_created'
  | 'project_updated'
  | 'task_created'
  | 'task_updated'
  | 'task_deleted'
  | 'task_moved'
  | 'comment_added'
  | 'member_added'
  | 'member_removed'
  | 'stage_changed'
  | 'task_assigned';

export interface IActivityLog extends Document {
  project: mongoose.Types.ObjectId;
  task?: string;
  user: mongoose.Types.ObjectId;
  action: ActivityAction;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const activityLogSchema = new mongoose.Schema<IActivityLog>(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    task: {
      type: String,
      ref: 'Task',
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'project_created',
        'project_updated',
        'task_created',
        'task_updated',
        'task_deleted',
        'task_moved',
        'comment_added',
        'member_added',
        'member_removed',
        'stage_changed',
        'task_assigned',
      ],
    },
    description: {
      type: String,
      required: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

activityLogSchema.index({ project: 1, createdAt: -1 });

const ActivityLog: Model<IActivityLog> = mongoose.model<IActivityLog>(
  'ActivityLog',
  activityLogSchema
);
export default ActivityLog;
