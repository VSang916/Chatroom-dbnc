const { getPool } = require("../connection");
const Attachment = require("./Attachment");

const MESSAGE_SELECT = `
  SELECT
    m.id,
    m.room_name,
    m.username,
    m.text,
    m.type,
    m.reply_to_id,
    m.is_edited,
    m.edited_at,
    m.is_deleted,
    m.timestamp,
    m.created_at,
    a.file_name AS attachment_file_name,
    a.file_size AS attachment_file_size,
    a.mime_type AS attachment_mime_type,
    a.url AS attachment_url,
    a.thumbnail_url AS attachment_thumbnail_url,
    a.width AS attachment_width,
    a.height AS attachment_height,
    rm.id AS reply_message_id,
    rm.username AS reply_username,
    rm.text AS reply_text
  FROM messages m
  LEFT JOIN LATERAL (
    SELECT file_name, file_size, mime_type, url, thumbnail_url, width, height
    FROM attachments
    WHERE message_id = m.id
    ORDER BY id ASC
    LIMIT 1
  ) a ON TRUE
  LEFT JOIN messages rm ON rm.id = m.reply_to_id
`;

const attachmentTypeFromMime = (mimeType = "") => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "voice";
  return "file";
};

const hydrateMessageRow = (row) => {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    room_name: row.room_name,
    username: row.username,
    text: row.text,
    type: row.type,
    reply_to_id: row.reply_to_id,
    is_edited: row.is_edited,
    edited_at: row.edited_at,
    is_deleted: row.is_deleted,
    timestamp: row.timestamp,
    created_at: row.created_at,
    reply_to: row.reply_message_id
      ? {
          id: row.reply_message_id,
          username: row.reply_username,
          text: row.reply_text,
        }
      : null,
    attachment: row.attachment_url
      ? {
          filename: row.attachment_file_name,
          size: row.attachment_file_size,
          mimeType: row.attachment_mime_type,
          url: row.attachment_url,
          thumbnail: row.attachment_thumbnail_url,
          width: row.attachment_width,
          height: row.attachment_height,
          type: attachmentTypeFromMime(row.attachment_mime_type),
        }
      : null,
  };
};

class Message {
  static async create({ roomName, username, text = "", type = "text", replyToId = null, attachment = null }) {
    const pool = getPool();

    const trimmedText = text.trim();
    if (!trimmedText && !attachment) {
      throw new Error("Message cannot be empty.");
    }

    const roomResult = await pool.query("SELECT id, name FROM rooms WHERE name = $1", [roomName]);
    const userResult = await pool.query("SELECT id, username FROM users WHERE username = $1", [username]);

    const room = roomResult.rows[0];
    const user = userResult.rows[0];

    if (!room) {
      throw new Error(`Room '${roomName}' does not exist`);
    }

    if (!user) {
      throw new Error(`User '${username}' does not exist`);
    }

    if (replyToId) {
      const replyResult = await pool.query("SELECT id FROM messages WHERE id = $1", [replyToId]);
      if (!replyResult.rows[0]) {
        throw new Error("Reply target was not found.");
      }
    }

    const insertResult = await pool.query(
      `INSERT INTO messages (
         room_id, user_id, room_name, username, text, type, reply_to_id, timestamp, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
       RETURNING id`,
      [room.id, user.id, room.name, user.username, trimmedText, type, replyToId]
    );

    const messageId = insertResult.rows[0].id;

    if (attachment) {
      await Attachment.create({
        messageId,
        fileName: attachment.filename,
        fileSize: attachment.size,
        mimeType: attachment.mimeType,
        url: attachment.url,
        thumbnailUrl: attachment.thumbnail || null,
        width: attachment.width || null,
        height: attachment.height || null,
      });
    }

    return this.findByIdWithDetails(messageId);
  }

  static async findByRoom(roomName, limit = 100) {
    const pool = getPool();
    const result = await pool.query(
      `${MESSAGE_SELECT}
       WHERE m.room_name = $1
       ORDER BY m.timestamp DESC
       LIMIT $2`,
      [roomName, limit]
    );

    return result.rows.reverse().map(hydrateMessageRow);
  }

  static async findById(id) {
    const pool = getPool();
    const result = await pool.query(`${MESSAGE_SELECT} WHERE m.id = $1`, [id]);
    return hydrateMessageRow(result.rows[0] || null);
  }

  static async deleteByRoom(roomName) {
    const pool = getPool();
    await pool.query("DELETE FROM messages WHERE room_name = $1", [roomName]);
  }

  static async delete(id) {
    const pool = getPool();
    await pool.query("DELETE FROM messages WHERE id = $1", [id]);
  }

  static async update(id, { text }) {
    const pool = getPool();
    await pool.query(
      `UPDATE messages
       SET text = $1, is_edited = TRUE, edited_at = NOW()
       WHERE id = $2`,
      [text, id]
    );

    return this.findByIdWithDetails(id);
  }

  static async findByIdWithDetails(id) {
    const pool = getPool();
    const result = await pool.query(`${MESSAGE_SELECT} WHERE m.id = $1`, [id]);
    return hydrateMessageRow(result.rows[0] || null);
  }
}

module.exports = Message;
