const DEFAULT_BACKEND_URL = "http://localhost:5000";

export const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL ||
  process.env.REACT_APP_ENDPOINT ||
  DEFAULT_BACKEND_URL;

export const SOCKET_URL =
  process.env.REACT_APP_SOCKET_URL ||
  process.env.REACT_APP_ENDPOINT ||
  DEFAULT_BACKEND_URL;
