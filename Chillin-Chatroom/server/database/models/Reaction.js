const { getPool } = require('../connection');

class Reaction {
  static async create({ messageId, username, emoji }) {
    const pool = getPool();

    const userResult = await pool.query(
      'SELECT id, username FROM users WHERE username = $1',
      [username]
    );
    const user = userResult.rows[0];

    if (!user) {
      throw new Error(`User '${username}' does not exist`);
    }

    try {
      const result = await pool.query(
        `INSERT INTO message_reactions (message_id, user_id, emoji, username, created_at)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING message_id, user_id, username, emoji, created_at`,
        [messageId, user.id, emoji, user.username]
      );
      return result.rows[0];
    } catch (error) {
      // Handle duplicate constraint violation (user already reacted with this emoji)
      if (error.code === '23505') {
        return null;
      }
      throw error;
    }
  }

  static async findByMessage(messageId) {
    const pool = getPool();
    const result = await pool.query(
      `SELECT message_id, user_id, username, emoji, created_at
       FROM message_reactions
       WHERE message_id = $1
       ORDER BY created_at ASC`,
      [messageId]
    );
    return result.rows;
  }

  static async delete({ messageId, username, emoji }) {
    const pool = getPool();
    const result = await pool.query(
      `DELETE FROM message_reactions
       WHERE message_id = $1 AND username = $2 AND emoji = $3
       RETURNING message_id`,
      [messageId, username, emoji]
    );
    return result.rows[0] || null;
  }

  static async getEmojiCount(messageId, emoji) {
    const pool = getPool();
    const result = await pool.query(
      `SELECT COUNT(*) as count
       FROM message_reactions
       WHERE message_id = $1 AND emoji = $2`,
      [messageId, emoji]
    );
    return parseInt(result.rows[0].count) || 0;
  }

  static async getUserReaction(messageId, username, emoji) {
    const pool = getPool();
    const result = await pool.query(
      `SELECT message_id FROM message_reactions
       WHERE message_id = $1 AND username = $2 AND emoji = $3`,
      [messageId, username, emoji]
    );
    return result.rows[0] || null;
  }
}

module.exports = Reaction;
