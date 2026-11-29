import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";

export type RunEventType = "status" | "text" | "tool_call" | "tool_result" | "approval" | "error" | "usage";
export interface RunEvent { type: RunEventType; payload: Record<string, unknown> }
export type LiveListener = (e: RunEvent) => void;

/**
 * Fan-out for run progress (Layers 1 & 12):
 *  - persisted to run_events (Supabase Realtime pushes them to the browser, survives reloads)
 *  - optionally pushed straight to an SSE stream for token-by-token streaming
 * Text deltas are buffered so we don't write one DB row per token.
 */
export class RunEmitter {
  private buffer = "";
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private runId: string, private orgId: string, private live?: LiveListener) {}

  emit(type: RunEventType, payload: Record<string, unknown>) {
    if (type === "text") {
      const delta = String(payload.delta ?? "");
      this.live?.({ type, payload: { delta } });
      this.buffer += delta;
      if (this.buffer.length >= 400) this.flushText();
      return;
    }
    this.flushText();
    this.live?.({ type, payload });
    this.persist(type, payload);
  }

  private flushText() {
    if (!this.buffer) return;
    const delta = this.buffer;
    this.buffer = "";
    this.persist("text", { delta });
  }

  private persist(type: RunEventType, payload: Record<string, unknown>) {
    this.chain = this.chain.then(async () => {
      const { error } = await adminClient().from("run_events").insert({ run_id: this.runId, org_id: this.orgId, type, payload });
      if (error) log.warn("run_event_insert_failed", { runId: this.runId, err: error.message });
    });
  }

  async close() {
    this.flushText();
    await this.chain;
  }
}
