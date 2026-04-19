const crypto = require("crypto");
const User = require("./database/models/User");
const { serializeUser } = require("./serializers");

// Simple password hashing (in production, use bcrypt)
const hashPassword = (password) => {
  return crypto.createHash("sha256").update(password).digest("hex");
};

const normalizeUsername = (username) => username.trim().toLowerCase();

const defaultAvatar = (username) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(username)}&background=random`;

const registerUser = async ({ username, password, email, avatar }) => {
  // Validate inputs
  if (!username || !password) {
    return { error: "Username and password are required!" };
  }

  const trimmedUsername = normalizeUsername(username);

  if (trimmedUsername.length < 3) {
    return { error: "Username must be at least 3 characters!" };
  }

  if (trimmedUsername.length > 20) {
    return { error: "Username must be at most 20 characters!" };
  }

  if (password.length < 6) {
    return { error: "Password must be at least 6 characters!" };
  }

  // Check if user already exists
  const existingUser = await User.findByUsername(trimmedUsername);
  if (existingUser) {
    if (!existingUser.is_guest) {
      return { error: "Username already taken!" };
    }

    const updatedUser = await User.update(trimmedUsername, {
      password: hashPassword(password),
      email: email || null,
      avatar: avatar || defaultAvatar(trimmedUsername),
      is_guest: false,
    });

    return { user: serializeUser(updatedUser) };
  }

  // Create user
  const user = await User.create({
    username: trimmedUsername,
    password: hashPassword(password),
    email: email || null,
    avatar: avatar || defaultAvatar(trimmedUsername),
    isGuest: false,
  });

  return { user: serializeUser(user) };
};

const loginUser = async ({ username, password }) => {
  // Validate inputs
  if (!username || !password) {
    return { error: "Username and password are required!" };
  }

  const trimmedUsername = normalizeUsername(username);

  // Get user from database
  const user = await User.findByUsername(trimmedUsername);
  if (!user) {
    return { error: "Invalid username or password!" };
  }

  // Verify password
  const hashedPassword = hashPassword(password);
  if (user.password !== hashedPassword) {
    return { error: "Invalid username or password!" };
  }

  return { user: serializeUser(user) };
};

const ensureGuestUser = async (username) => {
  const trimmedUsername = normalizeUsername(username);
  const existingUser = await User.findByUsername(trimmedUsername);

  if (existingUser) {
    return { user: serializeUser(existingUser), existingUser };
  }

  const guestUser = await User.create({
    username: trimmedUsername,
    password: hashPassword(`guest:${trimmedUsername}`),
    email: null,
    avatar: defaultAvatar(trimmedUsername),
    isGuest: true,
  });

  return { user: serializeUser(guestUser), existingUser: guestUser };
};

const generateSessionToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

module.exports = {
  hashPassword,
  registerUser,
  loginUser,
  ensureGuestUser,
  generateSessionToken,
};
