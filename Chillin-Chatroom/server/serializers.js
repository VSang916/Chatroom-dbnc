const serializeUser = (user) => {
  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    email: user.email || "",
    avatar: user.avatar || "",
    isGuest: Boolean(user.is_guest ?? user.isGuest),
    createdAt: user.created_at || user.createdAt || null,
    updatedAt: user.updated_at || user.updatedAt || null,
  };
};

const serializeRoom = (room) => {
  if (!room) return null;

  return {
    id: room.id,
    name: room.name,
    slug: room.slug || room.name,
    description: room.description || "",
    creator: room.creator || "anonymous",
    isPrivate: Boolean(room.is_private ?? room.isPrivate),
    memberCount: Number(room.member_count ?? room.memberCount ?? 0),
    createdAt: room.created_at || room.createdAt || null,
    updatedAt: room.updated_at || room.updatedAt || null,
  };
};

const serializeMessage = (message) => {
  if (!message) return null;

  const replySource = message.reply_to || message.replyTo || null;
  const attachmentSource = message.attachment || null;

  return {
    id: message.id,
    room: message.room_name || message.roomName || "",
    user: message.username || message.user || "",
    text: message.text || "",
    timestamp: message.timestamp || message.created_at || message.createdAt || null,
    type: message.type || "text",
    isEdited: Boolean(message.is_edited ?? message.isEdited),
    editedAt: message.edited_at || message.editedAt || null,
    replyTo: replySource
      ? {
          id: replySource.id,
          user: replySource.username || replySource.user || "",
          text: replySource.text || "",
        }
      : null,
    attachment: attachmentSource
      ? {
          filename: attachmentSource.filename || attachmentSource.file_name || "Attachment",
          size: attachmentSource.size || attachmentSource.file_size || 0,
          mimeType: attachmentSource.mimeType || attachmentSource.mime_type || "application/octet-stream",
          url: attachmentSource.url,
          thumbnail: attachmentSource.thumbnail || attachmentSource.thumbnail_url || null,
          width: attachmentSource.width || null,
          height: attachmentSource.height || null,
          type: attachmentSource.type || "file",
        }
      : null,
  };
};

const serializePresenceUser = (username, presence) => ({
  name: username,
  status: presence?.status || "online",
});

module.exports = {
  serializeUser,
  serializeRoom,
  serializeMessage,
  serializePresenceUser,
};
