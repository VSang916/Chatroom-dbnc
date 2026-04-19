import React, { useState, useEffect, useRef, useCallback } from "react";
import queryString from "query-string";

import InfoBar from "../InfoBar/InfoBar";
import Input from "../Input/Input";
import Messages from "../Messages/Messages";
import ConnectionStatus from "../ConnectionStatus/ConnectionStatus";
import Sidebar from "../Sidebar/Sidebar";
import MembersPanel from "../MembersPanel/MembersPanel";

import { useSocketConnection } from "../../hooks/useSocketConnection";
import { useOptimisticMessages } from "../../hooks/useOptimisticMessages";
import { SOCKET_URL, API_BASE_URL } from "../../config";

import "./Chat.css";

const Chat = ({ location }) => {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("");
  const [users, setUsers] = useState([]);
  const [message, setMessage] = useState("");
  const [typingUsers, setTypingUsers] = useState([]);
  const [replyingTo, setReplyingTo] = useState(null);
  const [availableRooms, setAvailableRooms] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showRoomSettings, setShowRoomSettings] = useState(false);

  const typingTimeoutRef = useRef(null);
  const ENDPOINT = SOCKET_URL;
  const normalizedName = name.trim().toLowerCase();

  const {
    socket,
    connectionState,
    error: connectionError,
    retryAttempt,
    maxRetryAttempts,
    retryDelay,
    connect,
    reconnect,
    isConnected,
  } = useSocketConnection(ENDPOINT);

  const {
    messages,
    addOptimisticMessage,
    confirmMessage,
    markMessageFailed,
    retryMessage,
    addReceivedMessage,
    queueMessage,
    getQueuedMessages,
    clearQueue,
    setAllMessages,
  } = useOptimisticMessages();

  const fetchRooms = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/rooms`);
      const data = await response.json();
      if (Array.isArray(data.rooms)) {
        setAvailableRooms(data.rooms);
      }
    } catch (error) {
      console.error("Error fetching rooms for chat:", error);
    }
  }, []);

  useEffect(() => {
    const { name: queryName, room: queryRoom } = queryString.parse(location.search);

    if (!queryName || !queryRoom) {
      window.location.href = "/";
      return;
    }

    setRoom(queryRoom);
    setName(queryName);
    localStorage.setItem("chatDisplayName", queryName);

    const socketInstance = connect();

    return () => {
      if (socketInstance) {
        socketInstance.disconnect();
      }
    };
  }, [location.search, connect]);

  useEffect(() => {
    fetchRooms();
  }, [fetchRooms]);

  useEffect(() => {
    if (!socket || !isConnected || !name || !room) return;

    socket.emit("join", { name, room }, (error) => {
      if (error) {
        alert(error);
        window.location.href = "/";
      }
    });

    const queuedMessages = getQueuedMessages();
    if (queuedMessages.length > 0) {
      queuedMessages.forEach((queuedMsg) => {
        socket.emit(
          "sendMessage",
          {
            text: queuedMsg.text,
            tempId: queuedMsg.tempId,
            replyToId: queuedMsg.replyTo?.id || null,
            attachment: queuedMsg.attachment || null,
            type: queuedMsg.type || undefined,
          },
          (error) => {
            if (error) {
              markMessageFailed(queuedMsg.tempId, error);
            }
          }
        );
      });
      clearQueue();
    }
  }, [socket, isConnected, name, room, getQueuedMessages, clearQueue, markMessageFailed]);

  useEffect(() => {
    if (!socket) return;

    const handleMessageHistory = ({ messages: historyMessages }) => {
      setAllMessages(historyMessages);
    };

    const handleMessage = (incomingMessage) => {
      if (incomingMessage.user !== normalizedName) {
        addReceivedMessage(incomingMessage);
      }
    };

    const handleMessageConfirmed = ({ tempId, id, timestamp, message: confirmedMessage }) => {
      confirmMessage(tempId, { id, timestamp, message: confirmedMessage });
    };

    const handleRoomData = ({ users: roomUsers }) => {
      setUsers(roomUsers);
      setAvailableRooms((prev) =>
        prev.map((item) =>
          item.name === room ? { ...item, memberCount: roomUsers.length } : item
        )
      );
    };

    const handleUserTyping = ({ user }) => {
      setTypingUsers((prev) => (prev.includes(user) ? prev : [...prev, user]));
    };

    const handleUserStoppedTyping = ({ user }) => {
      setTypingUsers((prev) => prev.filter((item) => item !== user));
    };

    socket.on("messageHistory", handleMessageHistory);
    socket.on("message", handleMessage);
    socket.on("messageConfirmed", handleMessageConfirmed);
    socket.on("roomData", handleRoomData);
    socket.on("userTyping", handleUserTyping);
    socket.on("userStoppedTyping", handleUserStoppedTyping);

    return () => {
      socket.off("messageHistory", handleMessageHistory);
      socket.off("message", handleMessage);
      socket.off("messageConfirmed", handleMessageConfirmed);
      socket.off("roomData", handleRoomData);
      socket.off("userTyping", handleUserTyping);
      socket.off("userStoppedTyping", handleUserStoppedTyping);
    };
  }, [socket, normalizedName, room, addReceivedMessage, confirmMessage, setAllMessages]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const stopTypingIfNeeded = useCallback(() => {
    if (socket && isConnected) {
      socket.emit("stopTyping");
    }

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  }, [socket, isConnected]);

  const sendMessage = useCallback(
    (event) => {
      event.preventDefault();

      if (!message.trim()) return;

      const messageText = message.trim();
      const activeReply = replyingTo;

      setMessage("");
      setReplyingTo(null);
      stopTypingIfNeeded();

      if (!socket || !isConnected) {
        queueMessage({ text: messageText, replyTo: activeReply }, name);
        addOptimisticMessage({ text: messageText, replyTo: activeReply }, normalizedName);
        return;
      }

      const tempId = addOptimisticMessage(
        { text: messageText, replyTo: activeReply },
        normalizedName
      );

      socket.emit(
        "sendMessage",
        { text: messageText, tempId, replyToId: activeReply?.id || null },
        (error) => {
          if (error) {
            markMessageFailed(tempId, error);
          }
        }
      );
    },
    [
      message,
      replyingTo,
      stopTypingIfNeeded,
      socket,
      isConnected,
      queueMessage,
      name,
      addOptimisticMessage,
      normalizedName,
      markMessageFailed,
    ]
  );

  const handleRetry = useCallback(
    (tempId) => {
      const failedMessage = retryMessage(tempId);
      if (!failedMessage || !socket || !isConnected) {
        return;
      }

      socket.emit(
        "sendMessage",
        {
          text: failedMessage.text,
          tempId: failedMessage.tempId,
          replyToId: failedMessage.replyTo?.id || null,
          attachment: failedMessage.attachment || null,
          type: failedMessage.type || undefined,
        },
        (error) => {
          if (error) {
            markMessageFailed(failedMessage.tempId, error);
          }
        }
      );
    },
    [socket, isConnected, retryMessage, markMessageFailed]
  );

  const handleTyping = useCallback(() => {
    if (!socket || !isConnected) return;

    socket.emit("typing");

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    typingTimeoutRef.current = setTimeout(() => {
      if (socket && isConnected) {
        socket.emit("stopTyping");
      }
    }, 1000);
  }, [socket, isConnected]);

  const handleReply = useCallback((messageData) => {
    setReplyingTo(messageData);
  }, []);

  const handleClearReply = useCallback(() => {
    setReplyingTo(null);
  }, []);

  const handleReact = useCallback(() => {}, []);

  const readFileAsDataUrl = useCallback(
    (file) =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsDataURL(file);
      }),
    []
  );

  const handleFileUpload = useCallback(
    async (file) => {
      if (!socket || !isConnected) {
        throw new Error("Please reconnect before uploading files.");
      }

      const fileDataUrl = await readFileAsDataUrl(file);
      const response = await fetch(`${API_BASE_URL}/api/uploads`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || "application/octet-stream",
          dataUrl: fileDataUrl,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Failed to upload file");
      }

      const activeReply = replyingTo;
      const caption = message.trim();

      setMessage("");
      setReplyingTo(null);
      stopTypingIfNeeded();

      const tempId = addOptimisticMessage(
        {
          text: caption,
          attachment: data.attachment,
          replyTo: activeReply,
          type: data.attachment.type,
        },
        normalizedName
      );

      socket.emit(
        "sendMessage",
        {
          text: caption,
          tempId,
          replyToId: activeReply?.id || null,
          attachment: data.attachment,
          type: data.attachment.type,
        },
        (error) => {
          if (error) {
            markMessageFailed(tempId, error);
          }
        }
      );
    },
    [
      socket,
      isConnected,
      readFileAsDataUrl,
      replyingTo,
      message,
      stopTypingIfNeeded,
      addOptimisticMessage,
      normalizedName,
      markMessageFailed,
    ]
  );

  const currentRoomInfo =
    availableRooms.find((item) => item.name === room) ||
    {
      name: room,
      description: room === "lobby" ? "Default public lobby" : "",
      creator: "system",
      memberCount: users.length,
    };

  const filteredMessages = !searchQuery.trim()
    ? messages
    : messages.filter((item) => {
        const haystack = `${item.user || ""} ${item.text || ""} ${item.replyTo?.text || ""}`.toLowerCase();
        return haystack.includes(searchQuery.trim().toLowerCase());
      });

  const toggleSearch = () => {
    setShowSearch((prev) => {
      const next = !prev;
      if (!next) {
        setSearchQuery("");
      }
      return next;
    });
  };

  return (
    <div className="chat-page">
      <ConnectionStatus
        connectionState={connectionState}
        error={connectionError}
        retryAttempt={retryAttempt}
        maxRetryAttempts={maxRetryAttempts}
        retryDelay={retryDelay}
        onRetry={reconnect}
      />

      <div className="chat-layout">
        <Sidebar
          currentRoom={room}
          currentUser={name}
          rooms={availableRooms}
          onlineUsers={users}
        />

        <div className="chat-center">
          <div className="chat-main">
            <InfoBar
              room={room}
              roomInfo={currentRoomInfo}
              onlineCount={users.length}
              isConnected={isConnected}
              showSearch={showSearch}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onToggleSearch={toggleSearch}
              onToggleSettings={() => setShowRoomSettings((prev) => !prev)}
            />
            <Messages
              messages={filteredMessages}
              name={name}
              onRetry={handleRetry}
              onReply={handleReply}
              onReact={handleReact}
            />
            {typingUsers.length > 0 && (
              <div className="typing-indicator-bar">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="typing-text">
                  {typingUsers.join(", ")} {typingUsers.length === 1 ? "is" : "are"} typing...
                </span>
              </div>
            )}
            <Input
              message={message}
              setMessage={setMessage}
              sendMessage={sendMessage}
              handleTyping={handleTyping}
              isConnected={isConnected}
              room={room}
              replyingTo={replyingTo}
              onClearReply={handleClearReply}
              onFileUpload={handleFileUpload}
            />
            <div className="connection-footer">
              <span className="connection-status">
                {isConnected ? "🟢 Connected" : "🔴 Disconnected"}
              </span>
            </div>

            {showRoomSettings && (
              <div className="room-settings-backdrop" onClick={() => setShowRoomSettings(false)}>
                <div className="room-settings-panel" onClick={(event) => event.stopPropagation()}>
                  <div className="room-settings-header">
                    <h3>Room Details</h3>
                    <button className="room-settings-close" onClick={() => setShowRoomSettings(false)}>
                      ×
                    </button>
                  </div>
                  <div className="room-settings-body">
                    <div className="room-settings-row">
                      <span className="room-settings-label">Room</span>
                      <span className="room-settings-value">#{currentRoomInfo.name || room}</span>
                    </div>
                    <div className="room-settings-row">
                      <span className="room-settings-label">Members online</span>
                      <span className="room-settings-value">{users.length}</span>
                    </div>
                    <div className="room-settings-row">
                      <span className="room-settings-label">Created by</span>
                      <span className="room-settings-value">{currentRoomInfo.creator || "unknown"}</span>
                    </div>
                    <div className="room-settings-column">
                      <span className="room-settings-label">Description</span>
                      <p className="room-settings-description">
                        {currentRoomInfo.description || "No description provided for this room."}
                      </p>
                    </div>
                    <div className="room-settings-column">
                      <span className="room-settings-label">Search result count</span>
                      <p className="room-settings-description">
                        {searchQuery.trim()
                          ? `${filteredMessages.length} message(s) match the current filter.`
                          : "Search is currently off."}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <MembersPanel users={users} currentUser={name} />
      </div>
    </div>
  );
};

export default Chat;
