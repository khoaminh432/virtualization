// src/api/client.js
import axios from "axios";
import API_BASE_URL, { getAuthToken } from "./apiConfig";

// Tạo instance axios chung
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

api.interceptors.request.use(config => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
