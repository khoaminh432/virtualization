const runtimeConfig =
  typeof window !== "undefined" && window.__RUNTIME_CONFIG__
    ? window.__RUNTIME_CONFIG__
    : {};

export const getRuntimeConfig = (name, fallback = "") =>
  runtimeConfig[name] || process.env[name] || fallback;
