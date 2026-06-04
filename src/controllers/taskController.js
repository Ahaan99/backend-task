const prisma = require('../db');

const createTask = async (req, res) => {
  try {
    const { title, description, dueDate, priority, assignedToId } = req.body;
    const projectId = req.resolvedProjectId;

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Title is required.' });
    }

    if (!dueDate) {
      return res.status(400).json({ error: 'Due date is required.' });
    }

    const parsedDueDate = new Date(dueDate);
    if (isNaN(parsedDueDate.getTime())) {
      return res.status(400).json({ error: 'Invalid due date format.' });
    }

    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId }
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    // Prepare assignment ID
    let finalAssignedToId = null;
    if (assignedToId !== undefined && assignedToId !== null) {
      const parsedAssigneeId = parseInt(assignedToId);
      if (isNaN(parsedAssigneeId)) {
        return res.status(400).json({ error: 'Invalid assignee ID.' });
      }
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: parsedAssigneeId
          }
        }
      });
      if (!member) {
        return res.status(400).json({ error: 'Assignee is not a member of this project.' });
      }
      finalAssignedToId = parsedAssigneeId;
    }

    const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
    const finalPriority = priority || 'MEDIUM';
    if (!validPriorities.includes(finalPriority)) {
      return res.status(400).json({ error: 'Invalid priority. Must be LOW, MEDIUM, or HIGH.' });
    }

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        description: description ? description.trim() : null,
        dueDate: parsedDueDate,
        priority: finalPriority,
        status: 'TODO',
        projectId,
        assignedToId: finalAssignedToId,
        creatorId: req.user.id
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true }
        },
        creator: {
          select: { id: true, name: true, email: true }
        }
      }
    });

    res.status(201).json({
      message: 'Task created successfully',
      task
    });
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: 'Internal server error creating task.' });
  }
};

const updateTask = async (req, res) => {
  try {
    const { id } = req.params;
    const taskId = parseInt(id);

    if (isNaN(taskId)) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    // Find current task
    const task = await prisma.task.findUnique({
      where: { id: taskId }
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    // Check user membership role (supplied by roleMiddleware checkProjectRole)
    const userRole = req.projectMember.role; // 'ADMIN' or 'MEMBER'

    const { title, description, dueDate, priority, status, assignedToId } = req.body;

    let updateData = {};

    if (userRole === 'ADMIN') {
      if (title !== undefined) {
        if (typeof title !== 'string' || !title.trim()) {
          return res.status(400).json({ error: 'Title cannot be empty.' });
        }
        updateData.title = title.trim();
      }
      if (description !== undefined) {
        updateData.description = description ? description.trim() : null;
      }
      if (dueDate !== undefined) {
        const parsedDueDate = new Date(dueDate);
        if (isNaN(parsedDueDate.getTime())) {
          return res.status(400).json({ error: 'Invalid due date format.' });
        }
        updateData.dueDate = parsedDueDate;
      }
      if (priority !== undefined) {
        const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
        if (!validPriorities.includes(priority)) {
          return res.status(400).json({ error: 'Invalid priority. Must be LOW, MEDIUM, or HIGH.' });
        }
        updateData.priority = priority;
      }
      if (status !== undefined) {
        const validStatuses = ['TODO', 'IN_PROGRESS', 'DONE'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: 'Invalid status. Must be TODO, IN_PROGRESS, or DONE.' });
        }
        updateData.status = status;
      }
      
      if (assignedToId !== undefined) {
        if (assignedToId === null) {
          updateData.assignedToId = null;
        } else {
          const parsedAssigneeId = parseInt(assignedToId);
          if (isNaN(parsedAssigneeId)) {
            return res.status(400).json({ error: 'Invalid assignee ID.' });
          }
          const member = await prisma.projectMember.findUnique({
            where: {
              projectId_userId: {
                projectId: task.projectId,
                userId: parsedAssigneeId
              }
            }
          });
          if (!member) {
            return res.status(400).json({ error: 'Assignee is not a member of this project.' });
          }
          updateData.assignedToId = parsedAssigneeId;
        }
      }
    } else {
      if (task.assignedToId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. Members can only update their own assigned tasks.' });
      }

      if (title !== undefined || description !== undefined || dueDate !== undefined || priority !== undefined || assignedToId !== undefined) {
        return res.status(403).json({ error: 'Permission denied. Members cannot modify task configurations.' });
      }

      if (status !== undefined) {
        const validStatuses = ['TODO', 'IN_PROGRESS', 'DONE'];
        if (!validStatuses.includes(status)) {
          return res.status(400).json({ error: 'Invalid status. Must be TODO, IN_PROGRESS, or DONE.' });
        }
        updateData.status = status;
      } else {
        return res.status(400).json({ error: 'Members are only authorized to change task status.' });
      }
    }

    const updatedTask = await prisma.task.update({
      where: { id: taskId },
      data: updateData,
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true }
        },
        creator: {
          select: { id: true, name: true, email: true }
        }
      }
    });

    res.json({
      message: 'Task updated successfully',
      task: updatedTask
    });
  } catch (error) {
    console.error('Update task error:', error);
    res.status(500).json({ error: 'Internal server error updating task.' });
  }
};

const deleteTask = async (req, res) => {
  try {
    const { id } = req.params;
    const taskId = parseInt(id);

    if (isNaN(taskId)) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId }
    });

    if (!task) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    // Delete task
    await prisma.task.delete({
      where: { id: taskId }
    });

    res.json({ message: 'Task deleted successfully.' });
  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({ error: 'Internal server error deleting task.' });
  }
};

module.exports = {
  createTask,
  updateTask,
  deleteTask
};
