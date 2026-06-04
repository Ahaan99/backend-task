const prisma = require('../db');

const resolveProjectId = async (req) => {
  let projectId = req.params.projectId || req.body.projectId || req.query.projectId;

  if (!projectId && req.params.id) {
    if (req.baseUrl === '/api/tasks' || req.originalUrl.startsWith('/api/tasks/')) {
      const task = await prisma.task.findUnique({
        where: { id: parseInt(req.params.id) },
        select: { projectId: true }
      });
      if (task) {
        projectId = task.projectId;
      }
    } else if (req.baseUrl === '/api/projects' || req.originalUrl.startsWith('/api/projects/')) {
      projectId = req.params.id;
    }
  }

  return projectId;
};

const checkProjectRole = (requiredRoles = []) => {
  return async (req, res, next) => {
    try {
      const projectId = await resolveProjectId(req);

      if (!projectId) {
        return res.status(400).json({ error: 'Project ID could not be identified.' });
      }

      const parsedProjectId = parseInt(projectId);
      if (isNaN(parsedProjectId)) {
        return res.status(400).json({ error: 'Invalid Project ID.' });
      }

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

      if (requiredRoles.length > 0 && !requiredRoles.includes(member.role)) {
        return res.status(403).json({ error: `Permission denied. Requires one of the following roles: ${requiredRoles.join(', ')}` });
      }

      req.projectMember = member;
      req.resolvedProjectId = parsedProjectId;
      next();
    } catch (error) {
      console.error('Role middleware error:', error);
      res.status(500).json({ error: 'Internal server error during authorization.' });
    }
  };
};

module.exports = { checkProjectRole };
