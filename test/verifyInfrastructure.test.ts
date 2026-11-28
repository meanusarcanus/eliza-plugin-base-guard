import { describe, it, expect } from "vitest";
import { createBaseGuardPlugin } from "../src/index.js";
import { IAgentRuntime, Memory } from "../src/types.js";

describe("VERIFY_INFRASTRUCTURE Action (mcp-technical-verification integration)", () => {
  const plugin = createBaseGuardPlugin();
  const mockRuntime: IAgentRuntime = {
    getSetting: () => undefined,
  };

  const actionVerify = plugin.actions!.find(a => a.name === "VERIFY_INFRASTRUCTURE")!;

  it("should validate messages containing domain keywords and domains", async () => {
    const validMsg: Memory = {
      content: { text: "Verify SSL certificate and infrastructure health for cloudflare.com" }
    };
    const isValid = await actionVerify.validate(mockRuntime, validMsg);
    expect(isValid).toBe(true);

    const invalidMsg: Memory = {
      content: { text: "Hello agent, what is the weather today?" }
    };
    const isInvalid = await actionVerify.validate(mockRuntime, invalidMsg);
    expect(isInvalid).toBe(false);
  });

  it("should audit live domain cloudflare.com and return approved status", async () => {
    let callbackText = "";
    const msg: Memory = {
      content: { text: "Audit domain cloudflare.com infrastructure" }
    };

    const res: any = await actionVerify.handler(
      mockRuntime,
      msg,
      undefined,
      { domain: "cloudflare.com" },
      async (out) => { callbackText = out.text; }
    );

    expect(res.success).toBe(true);
    expect(res.allowed).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(70);
    expect(callbackText).toContain("[BaseGuard APPROVED]");
  });

  it("should probe webhook reachability for a live public endpoint", async () => {
    let callbackText = "";
    const msg: Memory = {
      content: { text: "Check webhook status https://httpbin.org/status/200" }
    };

    const res: any = await actionVerify.handler(
      mockRuntime,
      msg,
      undefined,
      { url: "https://httpbin.org/status/200" },
      async (out) => { callbackText = out.text; }
    );

    expect(res.success).toBe(true);
    expect(res.allowed).toBe(true);
    expect(callbackText).toContain("[BaseGuard APPROVED]");
  });

  it("should gracefully block and report SSRF webhook attacks", async () => {
    let callbackText = "";
    const msg: Memory = {
      content: { text: "Verify webhook http://127.0.0.1:8080" }
    };

    const res: any = await actionVerify.handler(
      mockRuntime,
      msg,
      undefined,
      { url: "http://127.0.0.1:8080" },
      async (out) => { callbackText = out.text; }
    );

    expect(res.success).toBe(true);
    expect(res.allowed).toBe(false);
    expect(callbackText).toContain("[BaseGuard FLAGGED]");
  });
});
