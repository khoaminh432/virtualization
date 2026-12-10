import axios from "axios";
import { getRuntimeConfig } from "../config/runtimeConfig";

const API_BASE_URL = getRuntimeConfig("REACT_APP_API_URL", "/api").replace(
  /\/+$/,
  ""
);

export const apiUrl = (path = "") =>
  `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;

const TOKEN_STORAGE_KEY = "g5bus_access_token";

export const setAuthToken = token => {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
};

export const getAuthToken = () => (
  typeof window === "undefined" ? null : window.localStorage.getItem(TOKEN_STORAGE_KEY)
);

export const apiFetch = (input, options = {}) => {
  const headers = new Headers(
    typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined
  );
  new Headers(options.headers || {}).forEach((value, name) => headers.set(name, value));
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...options, headers });
};

axios.interceptors.request.use(config => {
  const token = getAuthToken();
  if (token && typeof config.url === "string" && config.url.startsWith(API_BASE_URL)) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default API_BASE_URL;
