"use client";

/** Browser -> OUR backend only. The browser never calls an AI provider directly (Layer 1). */
export class ClientApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function orgHeader(): Record<string, string> {
  try {
    const org = localStorage.getItem("mp_org"); // just a UI preference; server re-verifies membership
    return org ? { "x-org-id": org } : {};
  } catch {
    return {};
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...orgHeader(), ...(init.headers ?? {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined") window.location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    throw new ClientApiError(res.status, (data as { error?: string }).error ?? "Request failed");
  }
  return data as T;
}

/** Events sent over the agent SSE stream (see RunEventType in src/agents/events.ts). */
export type StreamEvent =
  | { type: "run" | "done"; payload: { runId: string } }
  | { type: "text"; payload: { delta: string } }
  | { type: "status"; payload: { status: string } }
  | { type: "tool_call"; payload: { id: string; tool: string } }
  | { type: "tool_result"; payload: { id: string; ok: boolean } }
  | { type: "approval"; payload: { approvalId: string; tool: string; summary: string } }
  | { type: "error"; payload: { message: string } }
  | { type: "usage"; payload: Record<string, unknown> };

/** Reads our Server-Sent Events stream and calls onEvent for each event (Layer 1 streaming UI). */
export async function streamAgent(agent: string, input: Record<string, string>, onEvent: (e: StreamEvent) => void, signal?: AbortSignal) {
  const res = await fetch(`/api/agents/${agent}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...orgHeader() },
    body: JSON.stringify({ input, mode: "stream" }),
    signal
  });
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}));
    throw new ClientApiError(res.status, (data as { error?: string }).error ?? "Could not start the agent");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue; // heartbeat comment
      try {
        onEvent(JSON.parse(line.slice(6)));
      } catch {
        /* ignore malformed chunk */
      }
    }
  }
}
