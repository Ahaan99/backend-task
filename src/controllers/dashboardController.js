const prisma = require('../db');

const getDashboardStats = async (req, res) => {
  try {
    const { projectId } = req.query;
    let targetProjectIds = [];

    if (projectId) {
      const parsedProjectId = parseInt(projectId);
      if (isNaN(parsedProjectId)) {
        return res.status(400).json({ error: 'Invalid Project ID.' });
      }

      // Check if user is a member of this project
      const member = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: parsedProjectId,
            userId: req.user.id
          }
        }
      });

      if (!member) {
        return res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
      }

      targetProjectIds = [parsedProjectId];
    } else {
      // Find all projects where the user is a member
      const memberships = await prisma.projectMember.findMany({
        where: { userId: req.user.id },
        select: { projectId: true }
      });

      targetProjectIds = memberships.map(m => m.projectId);
    }

    if (targetProjectIds.length === 0) {
      return res.json({
        totalTasks: 0,
        statusBreakdown: { TODO: 0, IN_PROGRESS: 0, DONE: 0 },
        priorityBreakdown: { LOW: 0, MEDIUM: 0, HIGH: 0 },
        tasksPerUser: [],
        overdueTasks: [],
        overdueCount: 0
      });
    }

    // Get all tasks in these projects
    const tasks = await prisma.task.findMany({
      where: {
        projectId: { in: targetProjectIds }
      },
      include: {
        assignedTo: {
          select: { id: true, name: true, email: true }
        },
        project: {
          select: { id: true, name: true }
        }
      }
    });

    const now = new Date();

    // Aggregations
    const totalTasks = tasks.length;
    const statusBreakdown = { TODO: 0, IN_PROGRESS: 0, DONE: 0 };
    const priorityBreakdown = { LOW: 0, MEDIUM: 0, HIGH: 0 };
    
    // Tasks per user calculation
    // We want to count tasks assigned to each user. If unassigned, we count it as "Unassigned".
    const userTaskMap = {};
    const overdueTasks = [];

    tasks.forEach(task => {
      // Status count
      if (statusBreakdown[task.status] !== undefined) {
        statusBreakdown[task.status]++;
      } else {
        statusBreakdown[task.status] = 1;
      }

      // Priority count
      if (priorityBreakdown[task.priority] !== undefined) {
        priorityBreakdown[task.priority]++;
      } else {
        priorityBreakdown[task.priority] = 1;
      }

      // Overdue check: Not DONE and dueDate < now
      const isOverdue = task.status !== 'DONE' && new Date(task.dueDate) < now;
      if (isOverdue) {
        overdueTasks.push(task);
      }

      // Tasks per user
      if (task.assignedTo) {
        const userId = task.assignedTo.id;
        if (!userTaskMap[userId]) {
          userTaskMap[userId] = {
            id: userId,
            name: task.assignedTo.name,
            email: task.assignedTo.email,
            taskCount: 0
          };
        }
        userTaskMap[userId].taskCount++;
      } else {
        if (!userTaskMap['unassigned']) {
          userTaskMap['unassigned'] = {
            id: null,
            name: 'Unassigned',
            email: 'N/A',
            taskCount: 0
          };
        }
        userTaskMap['unassigned'].taskCount++;
      }
    });

    const tasksPerUser = Object.values(userTaskMap).sort((a, b) => b.taskCount - a.taskCount);

    res.json({
      totalTasks,
      statusBreakdown,
      priorityBreakdown,
      tasksPerUser,
      overdueTasks: overdueTasks.map(task => ({
        id: task.id,
        title: task.title,
        dueDate: task.dueDate,
        priority: task.priority,
        status: task.status,
        projectId: task.projectId,
        projectName: task.project.name,
        assignedTo: task.assignedTo ? task.assignedTo.name : 'Unassigned'
      })),
      overdueCount: overdueTasks.length
    });

  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'Internal server error computing dashboard statistics.' });
  }
};

module.exports = {
  getDashboardStats
};
