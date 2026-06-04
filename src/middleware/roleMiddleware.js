const prisma = require('../db');

const checkProjectRole = (requiredRoles = []) => {
  return async (req, res, next) => {
    try {
      let projectId = req.params.projectId || req.body.projectId || req.query.projectId;
      
      // If we are modifying a project directly (e.g., PUT /api/projects/:id or DELETE /api/projects/:id)
      if (!projectId && req.baseUrl.includes('/projects') && req.params.id) {
        projectId = req.params.id;
      }

      // If we are accessing tasks directly (e.g. PUT /api/tasks/:id or DELETE /api/tasks/:id)
      if (!projectId && req.baseUrl.includes('/tasks') && req.params.id) {
        const task = await prisma.task.findUnique({
          where: { id: parseInt(req.params.id) },
          select: { projectId: true }
        });
        if (task) {
          projectId = task.projectId;
        }
      }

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
