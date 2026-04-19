const { getPool } = require("../connection");

class Attachment {
  static async create({
    messageId,
    fileName,
    fileSize,
    mimeType,
    url,
    thumbnailUrl = null,
    width = null,
    height = null,
  }) {
    const pool = getPool();
    const result = await pool.query(
      `INSERT INTO attachments (
         message_id, file_name, file_size, mime_type, url, thumbnail_url, width, height, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING id, message_id, file_name, file_size, mime_type, url, thumbnail_url, width, height, created_at`,
      [messageId, fileName, fileSize, mimeType, url, thumbnailUrl, width, height]
    );

    return result.rows[0];
  }
}

module.exports = Attachment;
