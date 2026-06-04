const prisma = require('../db');

const createTask = async (req, res) => {
  try {
    const { title, description, dueDate, priority, projectId, assignedToId } = req.body;

    if (!title || !projectId) {
      return res.status(400).json({ error: 'Title and Project ID are required.' });
    }

    if (!dueDate) {
      return res.status(400).json({ error: 'Due date is required.' });
    }

    // Verify project exists and user is ADMIN (roleMiddleware handles role validation)
    const project = await prisma.project.findUnique({
      where: { id: parseInt(projectId) }
    });

    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    // Prepare assignment ID
    let finalAssignedToId = null;
    if (assignedToId) {
      const parsedAssigneeId = parseInt(assignedToId);
      if (!isNaN(parsedAssigneeId)) {
        // Validate assignee is a member of the project
        const member = await prisma.projectMember.findUnique({
          where: {
            projectId_userId: {
              projectId: parseInt(projectId),
              userId: parsedAssigneeId
            }
          }
        });
        if (!member) {
          return res.status(400).json({ error: 'Assignee is not a member of this project.' });
        }
        finalAssignedToId = parsedAssigneeId;
      }
    }

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        description: description ? description.trim() : null,
        dueDate: new Date(dueDate),
        priority: priority || 'MEDIUM',
        status: 'TODO',
        projectId: parseInt(projectId),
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
      // Admins can update everything
      if (title !== undefined) updateData.title = title.trim();
      if (description !== undefined) updateData.description = description ? description.trim() : null;
      if (dueDate !== undefined) updateData.dueDate = new Date(dueDate);
      if (priority !== undefined) updateData.priority = priority;
      if (status !== undefined) updateData.status = status;
      
      if (assignedToId !== undefined) {
        if (assignedToId === null) {
          updateData.assignedToId = null;
        } else {
          const parsedAssigneeId = parseInt(assignedToId);
          if (!isNaN(parsedAssigneeId)) {
            // Verify membership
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
      }
    } else {
      // Members can only update the status of tasks ASSIGNED to them
      if (task.assignedToId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. Members can only update their own assigned tasks.' });
      }

      // Ensure they only update status
      if (status !== undefined) {
        updateData.status = status;
      } else {
        return res.status(400).json({ error: 'Members are only authorized to change task status.' });
      }

      // Check if they tried to update anything else
      if (title || description || dueDate || priority || assignedToId) {
        return res.status(403).json({ error: 'Permission denied. Members cannot modify task configurations.' });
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
