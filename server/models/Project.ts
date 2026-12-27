import mongoose, { Document, Model } from 'mongoose';
import type { UserRole } from './User';

export interface IProjectMember {
  user: mongoose.Types.ObjectId;
  role: UserRole;
}

export type ProjectStatus = 'Active' | 'Archived' | 'Completed';

export interface IProject extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  color: string;
  owner: mongoose.Types.ObjectId;
  members: IProjectMember[];
  workflowStages: string[];
  status: ProjectStatus;
  keyPrefix: string;
  taskCounter: number;
  createdAt: Date;
  updatedAt: Date;
}

const projectSchema = new mongoose.Schema<IProject>(
  {
    title: {
      type: String,
      required: [true, 'Project title is required'],
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    color: {
      type: String,
      default: '#3B82F6',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        role: {
          type: String,
          enum: ['Admin', 'Member', 'Viewer'],
          default: 'Member',
        },
      },
    ],
    workflowStages: [
      {
        type: String,
      },
    ],
    status: {
      type: String,
      enum: ['Active', 'Archived', 'Completed'],
      default: 'Active',
    },
    keyPrefix: {
      type: String,
      uppercase: true,
      trim: true,
    },
    taskCounter: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

projectSchema.virtual('tasks', {
  ref: 'Task',
  localField: '_id',
  foreignField: 'project',
});

projectSchema.pre('save', function (next) {
  if (this.isNew) {
    if (!this.workflowStages || this.workflowStages.length === 0) {
      this.workflowStages = ['Backlog', 'In Progress', 'Review', 'Done'];
    }

    if (!this.keyPrefix) {
      const words = this.title.split(/\s+/).filter((w) => w.length > 0);
      if (words.length >= 2) {
        this.keyPrefix = (words[0][0] + words[1][0]).toUpperCase();
      } else if (words.length === 1) {
        this.keyPrefix = words[0].substring(0, 2).toUpperCase();
      } else {
        this.keyPrefix = 'PRJ';
      }
    }
  }
  next();
});

const Project: Model<IProject> = mongoose.model<IProject>('Project', projectSchema);
export default Project;
