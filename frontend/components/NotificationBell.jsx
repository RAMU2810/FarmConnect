import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Check, CheckCheck, Trash2, X } from "lucide-react";
import { io } from "socket.io-client";
import { API_SOCKET_URL, deleteApi, getApi, patchApi } from "../src/api";

const formatTimestamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
};

function NotificationBell() {
  const containerRef = useRef(null);
  const requestInFlight = useRef(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [actionInFlight, setActionInFlight] = useState("");

  const loadNotifications = useCallback(async () => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const result = await getApi("/notifications");
      if (
        !Array.isArray(result?.data?.notifications) ||
        !Number.isInteger(result.data.unreadCount)
      ) {
        throw new Error("The server returned an invalid notifications list.");
      }
      setNotifications(result.data.notifications);
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(loadNotifications);
    const intervalId = window.setInterval(loadNotifications, 10000);
    window.addEventListener("focus", loadNotifications);
    const token = localStorage.getItem("authToken");
    const socket = token
      ? io(API_SOCKET_URL, { auth: { token } })
      : null;
    socket?.on("notification:new", loadNotifications);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadNotifications);
      socket?.disconnect();
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const unreadCount = notifications.filter((notification) => !notification.isRead).length;

  const markAsRead = async (id) => {
    setActionInFlight(id);
    setError("");
    try {
      const result = await patchApi(`/notifications/${encodeURIComponent(id)}/read`, {});
      setNotifications((current) => current.map((notification) =>
        notification.id === id
          ? result.data.notification
          : notification
      ));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setActionInFlight("");
    }
  };

  const markAllAsRead = async () => {
    setActionInFlight("all");
    setError("");
    try {
      await patchApi("/notifications/read-all", {});
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((notification) => ({
        ...notification,
        isRead: true,
        readAt: notification.readAt || readAt
      })));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setActionInFlight("");
    }
  };

  const deleteNotification = async (id) => {
    setActionInFlight(id);
    setError("");
    try {
      await deleteApi(`/notifications/${encodeURIComponent(id)}`);
      setNotifications((current) => current.filter((notification) => notification.id !== id));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setActionInFlight("");
    }
  };

  return (
    <div className="notification-bell-container" ref={containerRef}>
      <button
        className="notification-bell-trigger"
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        aria-controls="dashboard-notifications"
        title="Notifications"
        onClick={() => {
          const nextOpen = !open;
          setOpen(nextOpen);
          if (nextOpen) loadNotifications();
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="notification-bell-count" aria-hidden="true">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          className="notification-dropdown"
          id="dashboard-notifications"
          aria-label="Notifications"
        >
          <header className="notification-dropdown-header">
            <div>
              <h3>Notifications</h3>
              <p>{unreadCount} unread</p>
            </div>
            <div className="notification-dropdown-header-actions">
              <button
                type="button"
                className="notification-mark-all"
                disabled={!unreadCount || actionInFlight !== ""}
                onClick={markAllAsRead}
              >
                <CheckCheck size={15} aria-hidden="true" />
                <span>Mark all read</span>
              </button>
              <button
                type="button"
                className="notification-close"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          {error && <p className="notification-error" role="alert">{error}</p>}
          {loading ? (
            <p className="notification-empty">Loading notifications...</p>
          ) : notifications.length === 0 ? (
            <div className="notification-empty">
              <Bell size={22} aria-hidden="true" />
              <p>No notifications yet.</p>
            </div>
          ) : (
            <ul className="notification-list">
              {notifications.map((notification) => (
                <li
                  className={notification.isRead ? "notification-item" : "notification-item unread"}
                  key={notification.id}
                >
                  <div className="notification-item-content">
                    <p>{notification.message}</p>
                    <time dateTime={notification.createdAt}>
                      {formatTimestamp(notification.createdAt)}
                    </time>
                    <span className="notification-read-status">
                      {notification.isRead ? "Read" : "Unread"}
                    </span>
                  </div>
                  <div className="notification-item-actions">
                    {!notification.isRead && (
                      <button
                        type="button"
                        aria-label="Mark notification as read"
                        title="Mark as read"
                        disabled={actionInFlight !== ""}
                        onClick={() => markAsRead(notification.id)}
                      >
                        <Check size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Delete notification"
                      title="Delete notification"
                      disabled={actionInFlight !== ""}
                      onClick={() => deleteNotification(notification.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default NotificationBell;
