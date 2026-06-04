const prisma = require('../db');

const searchUsers = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) {
      // Return first 20 users by default as a helper list
      const users = await prisma.user.findMany({
        take: 20,
        select: { id: true, name: true, email: true }
      });
      return res.json(users);
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          { name: { contains: q } },
          { email: { contains: q } }
        ]
      },
      select: { id: true, name: true, email: true },
      take: 20
    });

    res.json(users);
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Internal server error searching users.' });
  }
};

module.exports = {
  searchUsers
};
