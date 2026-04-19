const crypto = require("crypto");
const Room = require("./database/models/Room");
const { serializeRoom } = require("./serializers");

const hashPassword = (password) => {
  return crypto.createHash("sha256").update(password).digest("hex");
};

const createRoom = async ({ name, description, password, creator }) => {
  if (!name) {
    return { error: "Room name is required!" };
  }

  const trimmedName = name.trim().toLowerCase();

  if (trimmedName.length === 0) {
    return { error: "Room name cannot be empty!" };
  }

  if (trimmedName.length > 30) {
    return { error: "Room name is too long! Maximum 30 characters." };
  }

  const existingRoom = await Room.findByName(trimmedName);
  if (existingRoom) {
    return { error: "Room name already exists!" };
  }

  const room = await Room.create({
    name: trimmedName,
    description: description || "",
    creator: creator || "anonymous",
    isPrivate: !!password,
    password: password ? hashPassword(password) : null,
  });

  return { room: serializeRoom(room) };
};

const joinRoom = async ({ roomName, password }) => {
  const normalizedRoomName = roomName?.trim().toLowerCase();

  if (!normalizedRoomName) {
    return { error: "Room name is required!" };
  }

  const room = await Room.findByName(normalizedRoomName);

  if (!room) {
    return { error: "Room not found!" };
  }

  if (room.is_private && room.password) {
    if (!password) {
      return { error: "Password required for this room!" };
    }

    const hashedPassword = hashPassword(password);
    if ((room.password || "") !== hashedPassword) {
      return { error: "Incorrect password!" };
    }
  }

  return { room: serializeRoom(room) };
};

const getRoomList = async () => {
  const rooms = await Room.findAll();
  return rooms.map(serializeRoom);
};

const updateRoomMemberCount = async (roomName, count) => {
  return Room.updateMemberCount(roomName, count);
};

module.exports = {
  createRoom,
  joinRoom,
  getRoomList,
  updateRoomMemberCount,
};
