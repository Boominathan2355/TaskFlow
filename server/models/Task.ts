import mongoose, { Document, Model } from 'mongoose';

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

export interface ITaskAttachment {
  _id?: mongoose.Types.ObjectId;
  filename?: string;
  url?: string;
  mimeType?: string;
  size?: number;
  uploadedBy?: mongoose.Types.ObjectId;
  uploadedAt?: Date;
}

export interface ITaskComment {
  _id?: mongoose.Types.ObjectId;
  text?: string;
  author?: mongoose.Types.ObjectId;
  createdAt?: Date;
}

export interface ITask extends Document<string> {
  _id: string;
  title: string;
  description: string;
  project: mongoose.Types.ObjectId;
  stage: string;
  priority: TaskPriority;
  dueDate: Date | null;
  assignedTo: mongoose.Types.ObjectId[];
  attachments: ITaskAttachment[];
  comments: ITaskComment[];
  createdBy: mongoose.Types.ObjectId;
  type: TaskType;
  votes: mongoose.Types.ObjectId[];
  watchers: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const taskSchema = new mongoose.Schema<ITask>(
  {
    _id: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    stage: {
      type: String,
      required: true,
      default: 'Backlog',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Urgent'],
      default: 'Medium',
    },
    dueDate: {
      type: Date,
      default: null,
    },
    assignedTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    attachments: [
      {
        filename: String,
        url: String,
        mimeType: String,
        size: Number,
        uploadedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    comments: [
      {
        text: String,
        author: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: [
        'Task',
        'Story',
        'Bug',
        'Change Request',
        'Epic',
        'Hotfix',
        'Maintenance',
        'Improvement',
      ],
      default: 'Task',
    },
    votes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    watchers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ project: 1, stage: 1 });
taskSchema.index({ project: 1, assignedTo: 1 });

const Task: Model<ITask> = mongoose.model<ITask>('Task', taskSchema);
export default Task;
