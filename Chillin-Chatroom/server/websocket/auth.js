const { sessionManager } = require('../redis');

/**
 * WebSocket authentication middleware
 * Validates token from query parameters
 */
const authenticateSocket = async (socket, next) => {
  try {
    // Get token from query params
    const token = socket.handshake.query?.token || socket.handshake.auth?.token;
    
    if (!token) {
      return next();
    }

    // Validate session token
    const sessionData = await sessionManager.getSession(token);
    
    if (!sessionData || !sessionData.userId) {
      socket.authError = 'Invalid or expired token';
      return next();
    }

    // Attach user info to socket
    socket.userId = sessionData.userId;
    socket.sessionId = token;
    
    // Update session with socket ID
    await sessionManager.updateSession(token, {
      socketId: socket.id
    });

    next();
  } catch (error) {
    console.error('Socket authentication error:', error);
    socket.authError = 'Authentication failed';
    next();
  }
};

module.exports = { authenticateSocket };
