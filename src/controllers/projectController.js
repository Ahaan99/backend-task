const prisma = require('../db');

const createProject = async (req, res) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Project name is required.' });
    }

    // Use Prisma transaction to create project and add creator as ADMIN
    const result = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          name: name.trim(),
          description: description ? description.trim() : null,
          creatorId: req.user.id
        }
      });

      const member = await tx.projectMember.create({
        data: {
          projectId: project.id,
          userId: req.user.id,
          role: 'ADMIN'
        }
      });

      return { project, member };
    });

    res.status(201).json({
      message: 'Project created successfully',
      project: result.project
    });
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Internal server error during project creation.' });
  }
};

const getProjects = async (req, res) => {
  try {
    // Find all projects where the user is a member
    const memberships = await prisma.projectMember.findMany({
      where: { userId: req.user.id },
      include: {
        project: {
          include: {
            creator: {
              select: { id: true, name: true, email: true }
            },
            _count: {
              select: { members: true, tasks: true }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const projects = memberships.map((membership) => ({
      ...membership.project,
      myRole: membership.role
    }));

    res.json(projects);
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ error: 'Internal server error fetching projects.' });
  }
};

const getProjectById = async (req, res) => {
  try {
    const { id } = req.params;
    const projectId = parseInt(id);

    if (isNaN(projectId)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }

    // Check membership
    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: req.user.id
        }
      }
    });

    if (!membership) {
      return res.status(403).json({ error: 'Access denied. You are not a member of this project.' });
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        creator: {
          select: { id: true, name: true, email: true }
        },
        members: {
          include: {
            user: {
              select: { id: true, name: true, email: true }
            }
          }
        },
        tasks: {
          include: {
            assignedTo: {
              select: { id: true, name: true, email: true }
            },
            creator: {
              select: { id: true, name: true, email: true }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    res.json({
      ...project,
      myRole: membership.role
    });
  } catch (error) {
    console.error('Get project details error:', error);
    res.status(500).json({ error: 'Internal server error fetching project details.' });
  }
};

const addMember = async (req, res) => {
  try {
    const projectId = req.resolvedProjectId; // provided by roleMiddleware
    const { email, role = 'MEMBER' } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'User email is required.' });
    }

    if (!['ADMIN', 'MEMBER'].includes(role.toUpperCase())) {
      return res.status(400).json({ error: 'Invalid role. Must be ADMIN or MEMBER.' });
    }

    // Find the user to add
    const userToAdd = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() }
    });

    if (!userToAdd) {
      return res.status(404).json({ error: 'User with this email is not registered.' });
    }

    // Check if already a member
    const existingMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: userToAdd.id
        }
      }
    });

    if (existingMember) {
      return res.status(400).json({ error: 'User is already a member of this project.' });
    }

    // Add user
    const member = await prisma.projectMember.create({
      data: {
        projectId,
        userId: userToAdd.id,
        role: role.toUpperCase()
      },
      include: {
        user: {
          select: { id: true, name: true, email: true }
        }
      }
    });

    res.status(201).json({
      message: 'Member added successfully',
      member
    });
  } catch (error) {
    console.error('Add member error:', error);
    res.status(500).json({ error: 'Internal server error adding member.' });
  }
};

const removeMember = async (req, res) => {
  try {
    const projectId = req.resolvedProjectId; // provided by roleMiddleware
    const { userId } = req.params;
    const targetUserId = parseInt(userId);

    if (isNaN(targetUserId)) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }

    // Check if member exists in project
    const member = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId,
          userId: targetUserId
        }
      }
    });

    if (!member) {
      return res.status(404).json({ error: 'Member not found in this project.' });
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId }
    });

    if (project.creatorId === targetUserId) {
      return res.status(400).json({ error: 'Cannot remove the project creator from the project.' });
    }

    // Prevent removing the last ADMIN
    const adminCount = await prisma.projectMember.count({
      where: {
        projectId,
        role: 'ADMIN'
      }
    });

    if (member.role === 'ADMIN' && adminCount <= 1) {
      return res.status(400).json({ error: 'Cannot remove the last admin from the project.' });
    }

    await prisma.projectMember.delete({
      where: {
        projectId_userId: {
          projectId,
          userId: targetUserId
        }
      }
    });

    // Clean up any tasks in the project assigned to this user (set to Null)
    await prisma.task.updateMany({
      where: {
        projectId,
        assignedToId: targetUserId
      },
      data: {
        assignedToId: null
      }
    });

    res.json({ message: 'Member removed successfully.' });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({ error: 'Internal server error removing member.' });
  }
};

const deleteProject = async (req, res) => {
  try {
    const projectId = req.resolvedProjectId;

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    if (project.creatorId !== req.user.id) {
      return res.status(403).json({ error: 'Only the project creator can delete this project.' });
    }

    await prisma.project.delete({ where: { id: projectId } });
    res.json({ message: 'Project deleted successfully.' });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ error: 'Internal server error deleting project.' });
  }
};

module.exports = {
  createProject,
  getProjects,
  getProjectById,
  addMember,
  removeMember,
  deleteProject
};
