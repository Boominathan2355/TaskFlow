import React, { useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import KanbanColumn from './KanbanColumn';
import TaskCard from '../molecules/TaskCard';
import type { Task } from '../../types';

export interface KanbanBoardProps {
  tasks: Task[];
  stages: string[];
  onTaskMove: (taskId: string, newStage: string) => void;
  onTaskClick: (task: Task) => void;
  onAddTask: (stage: string) => void;
  canEdit?: boolean;
}

const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  stages,
  onTaskMove,
  onTaskClick,
  onAddTask,
  canEdit = true,
}) => {
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent): void => {
    const task = tasks.find((t) => t._id === event.active.id) || null;
    setActiveTask(task);
  };

  const handleDragEnd = (event: DragEndEvent): void => {
    if (!canEdit) {
      setActiveTask(null);
      return;
    }

    const { active, over } = event;
    setActiveTask(null);

    if (!over) return;

    const taskId = String(active.id);
    const overId = String(over.id);
    const task = tasks.find((t) => t._id === taskId);
    if (!task) return;

    if (stages.includes(overId)) {
      if (task.stage !== overId) {
        onTaskMove(taskId, overId);
      }
      return;
    }

    const overTask = tasks.find((t) => t._id === overId);
    if (overTask && overTask.stage !== task.stage) {
      onTaskMove(taskId, overTask.stage);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex h-full gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => (
          <KanbanColumn
            key={stage}
            stage={stage}
            tasks={tasks.filter((task) => task.stage === stage)}
            onTaskClick={onTaskClick}
            onAddTask={onAddTask}
            canEdit={canEdit}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <TaskCard task={activeTask} onClick={() => {}} /> : null}
      </DragOverlay>
    </DndContext>
  );
};

export default KanbanBoard;
