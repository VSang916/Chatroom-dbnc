import React, { useCallback, useEffect, useRef } from "react";
import Message from "./Message/Message";
import "./Messages.css";

const Messages = ({ messages, name, onRetry, onReply, onReact }) => {
  const containerRef = useRef(null);
  const stickToBottomRef = useRef(true);

  // Check if messages are consecutive (same user within 5 minutes)
  const isConsecutiveMessage = (currentMsg, previousMsg) => {
    if (!previousMsg || !currentMsg) return false;
    if (currentMsg.user !== previousMsg.user) return false;
    if (currentMsg.user === 'admin') return false;
    
    const timeDiff = new Date(currentMsg.timestamp) - new Date(previousMsg.timestamp);
    const fiveMinutes = 5 * 60 * 1000;
    
    return timeDiff < fiveMinutes;
  };

  const handleScroll = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 96;
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !stickToBottomRef.current) {
      return;
    }

    container.scrollTop = container.scrollHeight;
  }, [messages]);

  return (
    <div className="messages-container" ref={containerRef} onScroll={handleScroll}>
      <div className="messages-list">
        {messages.length === 0 ? (
          <div className="messages-empty">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M4 6.5A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.5v7A2.5 2.5 0 0117.5 16H9l-5 4V6.5z"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
            <h3>No messages yet</h3>
            <p>Start the conversation. New messages will stay inside this chat panel and scroll here.</p>
          </div>
        ) : (
          messages.map((message, i) => {
            const previousMessage = i > 0 ? messages[i - 1] : null;
            const isConsecutive = isConsecutiveMessage(message, previousMessage);

            return (
              <div key={message.id || message.tempId || i}>
                <Message
                  message={message}
                  name={name}
                  onRetry={onRetry}
                  onReply={onReply}
                  onReact={onReact}
                  tempId={message.tempId}
                  previousMessage={previousMessage}
                  isConsecutive={isConsecutive}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Messages;
