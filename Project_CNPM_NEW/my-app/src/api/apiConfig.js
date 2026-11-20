import { getRuntimeConfig } from "../config/runtimeConfig";

const API_BASE_URL = getRuntimeConfig("REACT_APP_API_URL", "/api").replace(
  /\/+$/,
  ""
);

export const apiUrl = (path = "") =>
  `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;

export default API_BASE_URL;
