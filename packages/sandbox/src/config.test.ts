import { describe, expect, it } from "vitest";
import { databaseName, isSandboxEmail, sandboxEnabled } from "./config";

const SANDBOX_URL = "postgres://nhl:nhl@localhost:5432/nhl_sandbox";

describe("sandboxEnabled", () => {
  it("needs the flag, a non-production build and a sandbox database", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: SANDBOX_URL })).toBe(true);
  });
  it("is off for the live database even with the flag", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: "postgres://nhl:nhl@localhost:5432/nhl" })).toBe(false);
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: "postgres://nhl:nhl@localhost:5432/nhl_dev" })).toBe(false);
  });
  it("is off in production builds", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "production", DATABASE_URL: SANDBOX_URL })).toBe(false);
  });
  it("is off without the flag", () => {
    expect(sandboxEnabled({ NODE_ENV: "development", DATABASE_URL: SANDBOX_URL })).toBe(false);
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "true", NODE_ENV: "development", DATABASE_URL: SANDBOX_URL })).toBe(false);
  });
  it("is off with a missing or broken URL", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development" })).toBe(false);
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: "not a url" })).toBe(false);
  });
});

describe("helpers", () => {
  it("reads the database name", () => {
    expect(databaseName("postgres://u:p@h:5432/nhl_sandbox?sslmode=require")).toBe("nhl_sandbox");
  });
  it("recognises fake accounts only", () => {
    expect(isSandboxEmail("ava.lindqvist@sandbox.test")).toBe(true);
    expect(isSandboxEmail("someone@example.com")).toBe(false);
    expect(isSandboxEmail("x@sandbox.test.evil.com")).toBe(false);
  });
});
