const prisma = require('../db');

const DEFAULT_SEARCH_LIMIT = 20;

const searchUsers = async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || !q.trim()) {
      const users = await prisma.user.findMany({
        take: DEFAULT_SEARCH_LIMIT,
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' }
      });
      return res.json(users);
    }

    // Fetch broader set and filter case-insensitively in memory (SQLite limitation)
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' }
    });

    const lowerQuery = q.toLowerCase().trim();
    const filtered = users
      .filter(u => u.name.toLowerCase().includes(lowerQuery) || u.email.toLowerCase().includes(lowerQuery))
      .slice(0, DEFAULT_SEARCH_LIMIT);

    res.json(filtered);
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Internal server error searching users.' });
  }
};

module.exports = {
  searchUsers
};
