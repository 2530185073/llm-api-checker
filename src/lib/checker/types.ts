export type Protocol = "chat" | "responses" | "messages" | "gemini";
export type ProtocolChoice = Protocol | "auto";

export interface CompositionRequest {
  enabled: boolean;
  vendor: import("../composition/types").Vendor | "auto";
  mode: import("../composition/types").Mode;
  selected: Partial<Record<import("../composition/types").Vendor, string[]>>;
  ladderMax: number;
  ref?: { baseUrl: string; fetchBase: string; apiKey: string; model: string };
  secondModel?: string;
  /** With an explicit protocol, also allow vendor-native composition requests on other endpoints (opt-in). */
  allowNative: boolean;
}

export interface CheckOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  models: string[];
  concurrency: number;
  composition: CompositionRequest;
  protocol: ProtocolChoice;
  /** auto: detected per model; explicit: chosen by the user; url: implied by a pasted endpoint URL. */
  protocolSource: "auto" | "explicit" | "url";
}

export interface Endpoint {
  baseUrl: string;
  apiKey: string;
  model: string;
  protocol: Protocol;
  effort?: string;
}

export interface Usage {
  input: number | null;
  output: number | null;
  reasoning: number | null;
  cached: number | null;
}

export interface CallResult {
  ok: boolean;
  text: string;
  reasoningText: boolean;
  status: number | null;
  error: string | null;
  durationMs: number;
  ttftMs: number | null;
  usage: Usage;
  responseModel: string | null;
  responseId: string | null;
  finishReason: string | null;
  complete: boolean;
  systemFingerprint: string | null;
  headers: Record<string, string>;
}

export interface TokenizerSummary {
  kind: "exact" | "related" | "unknown";
  className: string;
  classId?: string;
  lab: string;
  confidence: number;
  probes: number;
  claim: { status: "consistent" | "inconsistent" | "uncertain"; probability: number; vendor: string } | null;
  baselineDrift: boolean;
  error?: string;
}

export interface CheckReport {
  startedAt: string;
  finishedAt: string;
  target: { host: string; protocol: Protocol; model: string };
  protocolDetection: { attempted: Protocol[]; chosen: Protocol; auto: boolean; source: "auto" | "explicit" | "url"; locked: boolean };
  composition: import("../composition/types").CompositionReport | null;
  overall: { score: number | null; level: "good" | "warn" | "bad" | "unknown"; summary: string };
  totals: { requests: number; durationMs: number };
}

export interface MultiReport {
  startedAt: string;
  finishedAt: string;
  host: string;
  reports: CheckReport[];
  errors: { model: string; message: string }[];
}

export type ProgressEvent =
  | { type: "stage"; stage: string; message: string; model?: string }
  | { type: "step"; group: "detect" | "composition"; id: string; label: string; state: "running" | "done" | "failed"; detail?: string; model?: string }
  | { type: "model"; model: string; report?: CheckReport; error?: string }
  | { type: "result"; report: MultiReport }
  | { type: "error"; message: string }
  | { type: "ping" };
