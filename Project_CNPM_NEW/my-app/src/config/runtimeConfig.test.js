import fs from "fs";
import path from "path";

const originalApiUrl = process.env.REACT_APP_API_URL;

afterEach(() => {
  if (originalApiUrl === undefined) {
    delete process.env.REACT_APP_API_URL;
  } else {
    process.env.REACT_APP_API_URL = originalApiUrl;
  }
  delete window.__RUNTIME_CONFIG__;
  jest.resetModules();
});

test("the public runtime config allows the build-time API URL", () => {
  const config = fs.readFileSync(
    path.join(process.cwd(), "public", "runtime-config.js"),
    "utf8"
  );
  window.eval(config);
  process.env.REACT_APP_API_URL = "https://example.test/api";

  const { getRuntimeConfig } = require("./runtimeConfig");
  expect(getRuntimeConfig("REACT_APP_API_URL", "/api")).toBe(
    "https://example.test/api"
  );
});

test("a nonempty runtime API URL overrides the build-time URL", () => {
  window.__RUNTIME_CONFIG__ = { REACT_APP_API_URL: "/runtime-api" };
  process.env.REACT_APP_API_URL = "https://example.test/api";

  const { getRuntimeConfig } = require("./runtimeConfig");
  expect(getRuntimeConfig("REACT_APP_API_URL", "/api")).toBe("/runtime-api");
});
