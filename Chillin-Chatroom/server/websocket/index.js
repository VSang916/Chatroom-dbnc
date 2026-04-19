const { authenticateSocket } = require("./auth");
const User = require("../database/models/User");
const Room = require("../database/models/Room");
const Message = require("../database/models/Message");
const { ensureGuestUser } = require("../auth");
const { sessionManager, presenceManager, cacheManager } = require("../redis");
const {
  serializeRoom,
  serializeMessage,
  serializePresenceUser,
} = require("../serializers");

const normalizeUsername = (value = "") => value.trim().toLowerCase();
const normalizeRoomName = (value = "") => value.trim().toLowerCase();

const validateUsername = (username) => {
  if (!username) {
    return "Name is required!";
  }

  if (username.length < 3) {
    return "Name must be at least 3 characters!";
  }

  if (username.length > 20) {
    return "Name must be at most 20 characters!";
  }

  if (!/^[a-zA-Z0-9]+$/.test(username)) {
    return "Only letters and numbers are allowed in names!";
  }

  return null;
};

const validateRoomName = (roomName) => {
  if (!roomName) {
    return "Room name is required!";
  }

  if (roomName.length > 30) {
    return "Room name is too long! Maximum 30 characters.";
  }

  return null;
};

const getSocketMetadata = (socket) => ({
  userAgent: socket.handshake.headers["user-agent"] || "unknown",
  ip:
    socket.handshake.headers["x-forwarded-for"] ||
    socket.handshake.address ||
    "unknown",
});

const emitRoomData = async (io, roomName) => {
  const memberNames = await presenceManager.getRoomMembers(roomName);
  const users = await Promise.all(
    memberNames.map(async (username) => {
      const presence = await presenceManager.getUserPresence(username);
      return serializePresenceUser(username, presence);
    })
  );

  const roomData = {
    room: roomName,
    users: users.sort((left, right) => left.name.localeCompare(right.name)),
  };

  io.to(roomName).emit("roomData", roomData);
  io.to(roomName).emit("room:data", roomData);
};

const ensureRoomExists = async (roomName, creator) => {
  let room = await Room.findByName(roomName);

  if (!room) {
    room = await Room.create({
      name: roomName,
      description: roomName === "lobby" ? "Default public lobby" : "",
      creator: creator || "system",
      isPrivate: false,
      password: null,
    });
  }

  return room;
};

const resolveSocketUser = async (socket, requestedName) => {
  const normalizedRequestedName = normalizeUsername(requestedName);

  if (socket.userId) {
    if (normalizedRequestedName && socket.userId !== normalizedRequestedName) {
      throw new Error("Authenticated user does not match selected name.");
    }

    const existingUser = await User.findByUsername(socket.userId);
    if (!existingUser) {
      throw new Error("Authenticated user was not found.");
    }

    return existingUser;
  }

  const usernameError = validateUsername(normalizedRequestedName);
  if (usernameError) {
    throw new Error(usernameError);
  }

  const existingUser = await User.findByUsername(normalizedRequestedName);
  if (existingUser) {
    if (!existingUser.is_guest) {
      throw new Error("This username is registered. Please log in first.");
    }

    return existingUser;
  }

  const guestResult = await ensureGuestUser(normalizedRequestedName);
  return guestResult.existingUser;
};

const attachSession = async (socket, username) => {
  if (socket.sessionId) {
    await sessionManager.updateSession(socket.sessionId, {
      userId: username,
      socketId: socket.id,
    });
    socket.userId = username;
    return socket.sessionId;
  }

  const sessionId = await sessionManager.createSession(
    username,
    socket.id,
    getSocketMetadata(socket)
  );

  socket.userId = username;
  socket.sessionId = sessionId;
  socket.sessionEphemeral = true;

  return sessionId;
};

const leaveCurrentRoom = async (socket, io) => {
  if (!socket.currentRoom || !socket.userId) {
    return;
  }

  const roomName = socket.currentRoom;

  socket.leave(roomName);
  await presenceManager.removeUserFromRoom(roomName, socket.userId);
  await presenceManager.removeUserTyping(roomName, socket.userId);
  await presenceManager.updatePresenceField(socket.userId, "currentRoom", "");
  await presenceManager.updatePresenceField(socket.userId, "typing", "false");

  const memberCount = await presenceManager.getRoomMemberCount(roomName);
  await Room.updateMemberCount(roomName, memberCount);
  await cacheManager.delete("rooms:list");

  socket.to(roomName).emit("userStoppedTyping", { user: socket.userId });
  socket.to(roomName).emit("room:user_left", {
    roomId: roomName,
    userId: socket.userId,
  });

  socket.currentRoom = null;
  await emitRoomData(io, roomName);
};

const joinRoom = async (socket, io, payload) => {
  const requestedRoom = normalizeRoomName(payload.room || payload.roomId);
  const roomError = validateRoomName(requestedRoom);
  if (roomError) {
    throw new Error(roomError);
  }

  const user = await resolveSocketUser(socket, payload.name || payload.username);
  await attachSession(socket, user.username);

  if (socket.currentRoom && socket.currentRoom !== requestedRoom) {
    await leaveCurrentRoom(socket, io);
  }

  const room = await ensureRoomExists(requestedRoom, user.username);

  socket.join(requestedRoom);
  socket.currentRoom = requestedRoom;

  await presenceManager.setUserPresence(user.username, {
    status: "online",
    currentRoom: requestedRoom,
    typing: "false",
  });
  await presenceManager.addUserToRoom(requestedRoom, user.username);

  const memberCount = await presenceManager.getRoomMemberCount(requestedRoom);
  await Room.updateMemberCount(requestedRoom, memberCount);
  await cacheManager.delete("rooms:list");

  const recentMessages = (await Message.findByRoom(requestedRoom, 100)).map(
    serializeMessage
  );
  const serializedRoom = serializeRoom({ ...room, member_count: memberCount });

  socket.emit("connected", {
    userId: user.username,
    sessionId: socket.sessionId,
    authError: socket.authError || null,
  });
  socket.emit("messageHistory", { messages: recentMessages });
  socket.emit("room:joined", {
    room: serializedRoom,
    recentMessages,
  });

  await emitRoomData(io, requestedRoom);

  return {
    room: serializedRoom,
    user,
  };
};

const sendMessage = async (socket, io, payload) => {
  if (!socket.userId || !socket.currentRoom) {
    throw new Error("You must join a room before sending messages.");
  }

  const text = (payload.text || payload.content || "").trim();
  const attachment = payload.attachment || null;
  const replyToId = payload.replyToId || null;

  if (!text && !attachment) {
    throw new Error("Message cannot be empty.");
  }

  if (text.length > 500) {
    throw new Error("Message is too long! Maximum 500 characters.");
  }

  const savedMessage = await Message.create({
    roomName: socket.currentRoom,
    username: socket.userId,
    text,
    type: payload.type || (attachment ? attachment.type || "file" : "text"),
    replyToId,
    attachment,
  });

  const serializedMessage = serializeMessage(savedMessage);

  socket.emit("messageConfirmed", {
    tempId: payload.tempId,
    id: serializedMessage.id,
    timestamp: serializedMessage.timestamp,
    message: serializedMessage,
  });
  socket.emit("message:confirmed", {
    tempId: payload.tempId,
    message: serializedMessage,
  });

  socket.to(socket.currentRoom).emit("message", serializedMessage);
  socket.to(socket.currentRoom).emit("message:new", {
    message: serializedMessage,
  });

  await cacheManager.deletePattern(`messages:${socket.currentRoom}:*`);
  await presenceManager.refreshPresence(socket.userId);

  return serializedMessage;
};

const startTyping = async (socket) => {
  if (!socket.userId || !socket.currentRoom) {
    return;
  }

  await presenceManager.setUserTyping(socket.currentRoom, socket.userId);
  await presenceManager.updatePresenceField(socket.userId, "typing", "true");
  socket.to(socket.currentRoom).emit("userTyping", { user: socket.userId });
};

const stopTyping = async (socket) => {
  if (!socket.userId || !socket.currentRoom) {
    return;
  }

  await presenceManager.removeUserTyping(socket.currentRoom, socket.userId);
  await presenceManager.updatePresenceField(socket.userId, "typing", "false");
  socket.to(socket.currentRoom).emit("userStoppedTyping", { user: socket.userId });
};

const handleDisconnect = async (socket, io) => {
  try {
    await stopTyping(socket);
    await leaveCurrentRoom(socket, io);

    if (socket.userId) {
      await presenceManager.deleteUserPresence(socket.userId);
    }

    if (socket.sessionId) {
      if (socket.sessionEphemeral) {
        await sessionManager.deleteSession(socket.sessionId);
      } else {
        await sessionManager.updateSession(socket.sessionId, { socketId: "" });
      }
    }
  } catch (error) {
    console.error("Disconnect handling failed:", error);
  }
};

const initializeWebSocket = (io) => {
  io.use(authenticateSocket);

  io.on("connection", (socket) => {
    console.log(`New WebSocket connection: ${socket.id}, User: ${socket.userId || "guest"}`);

    socket.on("join", async (payload, callback = () => {}) => {
      try {
        await joinRoom(socket, io, payload || {});
        callback();
      } catch (error) {
        callback(error.message);
      }
    });

    socket.on("room:join", async (payload, callback = () => {}) => {
      try {
        await joinRoom(socket, io, payload || {});
        callback();
      } catch (error) {
        socket.emit("room:error", { message: error.message });
        callback(error.message);
      }
    });

    socket.on("sendMessage", async (payload, callback = () => {}) => {
      try {
        await sendMessage(socket, io, payload || {});
        callback();
      } catch (error) {
        callback(error.message);
      }
    });

    socket.on("message:send", async (payload, callback = () => {}) => {
      try {
        await sendMessage(socket, io, {
          tempId: payload?.tempId,
          text: payload?.content || payload?.text,
          replyToId: payload?.replyToId,
          attachment: payload?.attachment,
          type: payload?.type,
        });
        callback();
      } catch (error) {
        socket.emit("message:error", { message: error.message, tempId: payload?.tempId });
        callback(error.message);
      }
    });

    socket.on("typing", async () => {
      await startTyping(socket);
    });

    socket.on("typing:start", async () => {
      await startTyping(socket);
    });

    socket.on("stopTyping", async () => {
      await stopTyping(socket);
    });

    socket.on("typing:stop", async () => {
      await stopTyping(socket);
    });

    socket.on("heartbeat", async () => {
      if (socket.userId) {
        await presenceManager.refreshPresence(socket.userId);
      }

      if (socket.sessionId) {
        await sessionManager.refreshSession(socket.sessionId);
      }
    });

    socket.on("disconnect", async () => {
      await handleDisconnect(socket, io);
    });
  });

  io.engine.on("connection_error", (error) => {
    console.error("Connection error:", error);
  });

  console.log("WebSocket handlers initialized");
};

module.exports = { initializeWebSocket };
