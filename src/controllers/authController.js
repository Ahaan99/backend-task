const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const validator = require('validator');
const prisma = require('../db');

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Please provide a valid name.' });
    }

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Please provide a valid email.' });
    }

    if (!validator.isEmail(email.trim())) {
      return res.status(400).json({ error: 'Invalid email format.' });
    }

    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user along with a default onboarding project and tasks
    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: name.trim(),
          email: email.toLowerCase().trim(),
          password: hashedPassword
        }
      });

      const onboardingProject = await tx.project.create({
        data: {
          name: 'Getting Started 🚀',
          description: 'Welcome to TeamSync! This onboarding workspace project has been created automatically to help you explore features.',
          creatorId: newUser.id
        }
      });

      await tx.projectMember.create({
        data: {
          projectId: onboardingProject.id,
          userId: newUser.id,
          role: 'ADMIN'
        }
      });

      const now = new Date();
      const futureDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days later
      const pastDate = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000); // 3 days ago (overdue!)

      await tx.task.createMany({
        data: [
          {
            title: 'Explore your Kanban Board 📋',
            description: 'Click on tasks to see details, transition statuses, or change assignees.',
            dueDate: futureDate,
            priority: 'LOW',
            status: 'TODO',
            projectId: onboardingProject.id,
            creatorId: newUser.id,
            assignedToId: newUser.id
          },
          {
            title: 'Invite team members 👥',
            description: 'Click on the "Team Members" button in the project header to invite your teammates by email.',
            dueDate: futureDate,
            priority: 'MEDIUM',
            status: 'TODO',
            projectId: onboardingProject.id,
            creatorId: newUser.id,
            assignedToId: newUser.id
          },
          {
            title: 'Update task status by clicking me 🚀',
            description: 'Change status to DONE to watch the dashboard completion rate dynamically calculate.',
            dueDate: futureDate,
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            projectId: onboardingProject.id,
            creatorId: newUser.id,
            assignedToId: newUser.id
          },
          {
            title: 'Resolve overdue tasks immediately ⚠️',
            description: 'This task is flagged as overdue because its due date has passed. Correct the status or date!',
            dueDate: pastDate,
            priority: 'HIGH',
            status: 'TODO',
            projectId: onboardingProject.id,
            creatorId: newUser.id,
            assignedToId: newUser.id
          }
        ]
      });

      return newUser;
    });

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error during registration.' });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Please provide a valid email.' });
    }

    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() }
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
};

const getProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json(user);
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ error: 'Internal server error.' });
  }
};

module.exports = {
  register,
  login,
  getProfile
};
