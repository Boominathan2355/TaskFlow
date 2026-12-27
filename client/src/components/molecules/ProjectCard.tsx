import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Clock, Layers } from 'lucide-react';
import { format } from 'date-fns';
import type { Project, Task } from '../../types';

const Progress: React.FC<{ value: number; className?: string }> = ({
  value,
  className = '',
}) => (
  <div className={`w-full bg-muted/50 rounded-full h-2 overflow-hidden ${className}`}>
    <div
      className="bg-primary h-full rounded-full transition-all duration-300 ease-in-out"
      style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
    />
  </div>
);

interface TaskWithOptionalStatus extends Task {
  status?: string;
}

const ProjectCard: React.FC<{ project: Project }> = ({ project }) => {
  const tasks = (project.tasks || []) as TaskWithOptionalStatus[];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter(
    (t) => t.status === 'done' || t.stage === 'Done' || t.status === 'completed'
  ).length;

  const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  const activeTasks = tasks.filter(
    (t) => (t.status === 'in-progress' || t.stage === 'In Progress') && t.status !== 'done'
  ).length;

  const overdueTasks = tasks.filter(
    (t) =>
      t.dueDate &&
      new Date(t.dueDate) < new Date() &&
      t.status !== 'done' &&
      t.stage !== 'Done'
  ).length;

  const backlogTasks = tasks.filter((t) => t.stage === 'Backlog').length;
  const members = project.members || [];

  return (
    <Link to={`/projects/${project._id}`} className="block group no-underline">
      <div className="bg-card hover:shadow-lg transition-all duration-200 border border-border rounded-xl p-6 relative overflow-hidden h-full flex flex-col">
        <div
          className="absolute left-0 top-0 bottom-0 w-1.5"
          style={{ backgroundColor: project.color || '#3B82F6' }}
        />

        <div className="pl-3 mb-auto">
          <h3 className="font-semibold text-lg mb-2 group-hover:text-primary transition-colors line-clamp-1">
            {project.title}
          </h3>
          <p className="text-sm text-muted-foreground line-clamp-2 h-10 mb-4">
            {project.description || 'No description provided'}
          </p>

          <div className="space-y-2 mb-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progress</span>
              <span>
                {completedTasks} / {totalTasks} tasks
              </span>
            </div>
            <Progress value={progress} />
          </div>

          <div className="flex items-center gap-4 text-xs mb-6">
            <div className="flex items-center gap-1 text-info">
              <Clock className="w-3.5 h-3.5" />
              <span>{activeTasks} active</span>
            </div>

            {overdueTasks > 0 && (
              <div className="flex items-center gap-1 text-destructive">
                <Calendar className="w-3.5 h-3.5" />
                <span>{overdueTasks} overdue</span>
              </div>
            )}

            <div className="flex items-center gap-1 text-success">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{completedTasks} done</span>
            </div>

            {backlogTasks > 0 && (
              <div className="flex items-center gap-1 text-muted-foreground">
                <Layers className="w-3.5 h-3.5 opacity-70" />
                <span>{backlogTasks} backlog</span>
              </div>
            )}
          </div>
        </div>

        <div className="pl-3 flex items-center justify-between pt-4 border-t border-border mt-auto">
          <div className="flex -space-x-2">
            {members.map((member) =>
              member?.user ? (
                <div
                  key={member.user._id || member.user.id}
                  className="w-8 h-8 rounded-full border-2 border-background bg-muted flex items-center justify-center overflow-hidden"
                  title={member.user.name}
                >
                  {member.user.avatar ? (
                    <img
                      src={member.user.avatar}
                      alt={member.user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-medium text-muted-foreground">
                      {member.user.name?.charAt(0) || '?'}
                    </span>
                  )}
                </div>
              ) : null
            )}
          </div>

          <span className="text-xs text-muted-foreground">
            {project.updatedAt ? format(new Date(project.updatedAt), 'MMM d, yyyy') : ''}
          </span>
        </div>
      </div>
    </Link>
  );
};

export default ProjectCard;
