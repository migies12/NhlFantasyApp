import { describe, expect, it } from "vitest";
import { databaseName, isSandboxEmail, sandboxEnabled, sandboxUpstream } from "./config";

const SANDBOX_URL = "postgres://nhl:nhl@localhost:5432/nhl_sandbox";

describe("sandboxEnabled", () => {
  it("needs the flag and a sandbox database", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: SANDBOX_URL })).toBe(true);
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "production", DATABASE_URL: SANDBOX_URL })).toBe(true);
  });
  it("is off for the live database even with the flag", () => {
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: "postgres://nhl:nhl@localhost:5432/nhl" })).toBe(false);
    expect(sandboxEnabled({ RINK_LAB_SANDBOX: "1", NODE_ENV: "development", DATABASE_URL: "postgres://nhl:nhl@localhost:5432/nhl_dev" })).toBe(false);
  });
  it("is off for the live server's setup", () => {
    expect(sandboxEnabled({ NODE_ENV: "production", DATABASE_URL: "postgres://nhl:nhl@localhost:5432/nhl" })).toBe(false);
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

describe("sandboxUpstream", () => {
  it("is off unless set", () => {
    expect(sandboxUpstream({})).toBeNull();
    expect(sandboxUpstream({ RINK_LAB_SANDBOX_UPSTREAM: "" })).toBeNull();
  });
  it("accepts an http address", () => {
    expect(sandboxUpstream({ RINK_LAB_SANDBOX_UPSTREAM: "http://localhost:3003/" })).toBe("http://localhost:3003");
  });
  it("rejects junk and other protocols", () => {
    expect(sandboxUpstream({ RINK_LAB_SANDBOX_UPSTREAM: "nope" })).toBeNull();
    expect(sandboxUpstream({ RINK_LAB_SANDBOX_UPSTREAM: "file:///etc" })).toBeNull();
  });
  it("is never set on the sandbox server itself", () => {
    expect(sandboxUpstream({ RINK_LAB_SANDBOX: "1", DATABASE_URL: SANDBOX_URL, RINK_LAB_SANDBOX_UPSTREAM: "http://localhost:3003" })).toBeNull();
  });
});
