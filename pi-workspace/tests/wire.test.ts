import { describe, expect, it } from "vitest";
import { EventEnvelopeSchema, JsonlDecoder, PROTOCOL_VERSION, RequestSchema, ResponseSchema } from "@pi-workspace/protocol";

describe("protocol", () => {
  it("validates versioned requests and structured responses", () => {
    expect(RequestSchema.parse({ version: 1, id: "r1", method: "system.health", params: {} }).method).toBe("system.health");
    expect(() => RequestSchema.parse({ version: 2, id: "r1", method: "system.health", params: {} })).toThrow();
    expect(ResponseSchema.parse({ version: 1, id: "r1", ok: false, error: { code: "BAD", message: "bad", retryable: false } }).ok).toBe(false);
  });
  it("decodes fragmented NDJSON and preserves unicode separators", () => {
    const decoder = new JsonlDecoder(); const separator = String.fromCodePoint(0x2028);
    expect(decoder.push('{"a":"x').values).toEqual([]);
    const result = decoder.push(`${separator}y"}\n{"b":2}\n`);
    expect(result.errors).toEqual([]); expect(result.values).toEqual([{ a: `x${separator}y` }, { b: 2 }]);
  });
  it("rejects malformed lines without losing later messages", () => {
    const result = new JsonlDecoder().push('{bad}\n{"ok":true}\n');
    expect(result.errors).toHaveLength(1); expect(result.values).toEqual([{ ok: true }]);
  });
  it("validates event envelopes", () => {
    const event = { id: "e", sequence: 1, type: "agent.created", timestamp: new Date().toISOString(), projectId: "p", taskId: null, agentId: null, subagentId: null, summary: "created", details: {} };
    expect(EventEnvelopeSchema.parse({ version: PROTOCOL_VERSION, kind: "event", event }).event.sequence).toBe(1);
  });
});
