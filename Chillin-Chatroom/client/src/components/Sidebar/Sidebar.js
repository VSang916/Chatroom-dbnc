import React from "react";
import { Link } from "react-router-dom";
import "./Sidebar.css";

const roomEmoji = (roomName = "") => {
  const normalized = roomName.toLowerCase();
  if (normalized.includes("game")) return "🎮";
  if (normalized.includes("tech") || normalized.includes("dev")) return "💻";
  if (normalized.includes("random")) return "🎲";
  if (normalized.includes("music")) return "🎵";
  if (normalized.includes("database")) return "🗄️";
  return "💬";
};

const Sidebar = ({ currentRoom, currentUser, rooms = [], onlineUsers = [] }) => {
  const getStatusIndicator = (memberCount) => {
    if (memberCount > 0) return "🟢";
    return "⚫";
  };

  const displayName = currentUser || localStorage.getItem("chatDisplayName") || "guest";

  return (
    <div className="chat-sidebar">
      <div className="sidebar-header">
        <Link to="/" className="sidebar-brand">
          <div className="logo-icon gradient-blue">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M2 1H1C0.447715 1 0 1.44772 0 2V3C0 3.55228 0.447715 4 1 4H2C2.55228 4 3 3.55228 3 3V2C3 1.44772 2.55228 1 2 1Z" fill="white"/>
              <path d="M6 1H5C4.44772 1 4 1.44772 4 2V3C4 3.55228 4.44772 4 5 4H6C6.55228 4 7 3.55228 7 3V2C7 1.44772 6.55228 1 6 1Z" fill="white"/>
              <path d="M10 1H9C8.44772 1 8 1.44772 8 2V3C8 3.55228 8.44772 4 9 4H10C10.5523 4 11 3.55228 11 3V2C11 1.44772 10.5523 1 10 1Z" fill="white"/>
            </svg>
          </div>
          <span className="brand-text">SPACES</span>
        </Link>
      </div>

      <div className="sidebar-content">
        <div className="sidebar-section">
          <div className="section-header">
            <span className="section-title">ROOMS</span>
          </div>
          <div className="rooms-list">
            {rooms.length === 0 ? (
              <div className="sidebar-empty-state">No rooms available</div>
            ) : (
              rooms.map((room) => (
                <Link
                  key={room.name}
                  to={`/chat?name=${encodeURIComponent(displayName)}&room=${encodeURIComponent(room.name)}`}
                  className={`room-item ${room.name === currentRoom ? "active" : ""}`}
                >
                  <span className="room-emoji">{roomEmoji(room.name)}</span>
                  <div className="room-item-info">
                    <span className="room-name">{room.name}</span>
                    <div className="room-meta">
                      <span className="status-indicator">{getStatusIndicator(room.memberCount || 0)}</span>
                      <span className="room-online">{room.memberCount || 0} online</span>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-header">
            <span className="section-title">ONLINE USERS</span>
          </div>
          <div className="dms-list">
            {onlineUsers.length === 0 ? (
              <div className="sidebar-empty-state">No active users in this room</div>
            ) : (
              onlineUsers.map((user) => (
                <div key={user.name} className="dm-item">
                  <div className="dm-avatar">
                    <span className="avatar-text">{user.name.charAt(0).toUpperCase()}</span>
                    <span className="dm-status">{user.status === "offline" ? "⚫" : "🟢"}</span>
                  </div>
                  <span className="dm-name">{user.name}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="sidebar-footer">
        <Link to={`/rooms?name=${encodeURIComponent(displayName)}`} className="add-room-btn">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M8 3V13M3 8H13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          <span>Add Room</span>
        </Link>
      </div>
    </div>
  );
};

export default Sidebar;
