import { callModel } from "./client";
import { runCases, summarize } from "../composition/engine";
import { detectVendor, VENDOR_LABEL } from "../composition/facts";
import { Ctx } from "../composition/http";
import { CASES, defaultSelection } from "../composition/registry";
import type { CompositionReport } from "../composition/types";
import type {
  CheckOptions,
  CheckReport,
  MultiReport,
  Endpoint,
  ProgressEvent,
  Protocol,
} from "./types";

const CONCURRENCY = 4;

export type Limiter = <T>(task: () => Promise<T>) => Promise<T>;

export function limiter(max: number): Limiter {
  let active = 0;
  const queue: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await task();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

function protocolOrder(model: string): Protocol[] {
  if (/claude|anthropic/i.test(model)) return ["messages", "chat", "responses"];
  if (/gemini|gemma/i.test(model)) return ["gemini", "chat", "responses"];
  return ["chat", "responses", "messages", "gemini"];
}

const PROTOCOL_NAMES: Record<Protocol, string> = {
  chat: "OpenAI Chat Completions",
  responses: "OpenAI Responses",
  messages: "Anthropic Messages",
  gemini: "Gemini generateContent",
};

export async function detectProtocol(
  base: Omit<Endpoint, "protocol">,
  fetchBase: string,
  emit: (event: ProgressEvent) => void,
  signal?: AbortSignal,
): Promise<{ protocol: Protocol; attempted: Protocol[] }> {
  const attempted: Protocol[] = [];
  const errors: string[] = [];
  for (const protocol of protocolOrder(base.model)) {
    attempted.push(protocol);
    emit({ type: "step", group: "detect", id: protocol, label: `尝试 ${PROTOCOL_NAMES[protocol]}`, state: "running" });
    const call = await callModel({ ...base, protocol, effort: undefined }, fetchBase, {
      prompt: "Reply with OK.",
      maxTokens: protocol === "messages" ? 16 : undefined,
      timeoutMs: 60_000,
      signal,
    });
    if (call.ok) {
      emit({ type: "step", group: "detect", id: protocol, label: `${PROTOCOL_NAMES[protocol]} 可用`, state: "done", detail: `${call.durationMs} ms` });
      return { protocol, attempted };
    }
    errors.push(`${PROTOCOL_NAMES[protocol]}：${call.error}`);
    emit({ type: "step", group: "detect", id: protocol, label: `${PROTOCOL_NAMES[protocol]} 不可用`, state: "failed", detail: call.error ?? undefined });
    if (call.status === 401 || call.status === 403) break;
  }
  throw new Error(`没有可用的协议。\n${errors.join("\n")}`);
}

export async function runCheck(
  options: CheckOptions,
  fetchBase: string,
  displayHost: string,
  emit: (event: ProgressEvent) => void,
  signal?: AbortSignal,
  pool: Limiter = limiter(CONCURRENCY),
): Promise<CheckReport> {
  const started = Date.now();
  const startedAt = new Date().toISOString();
  const base = { baseUrl: options.baseUrl, apiKey: options.apiKey, model: options.model };
  let protocol: Protocol;
  let attempted: Protocol[];
  if (options.protocol === "auto") {
    emit({ type: "stage", stage: "detect", message: "正在自动识别接口协议" });
    ({ protocol, attempted } = await pool(() => detectProtocol(base, fetchBase, emit, signal)));
  } else {
    protocol = options.protocol;
    attempted = [protocol];
  }
  const compositionTask = async (): Promise<CompositionReport | null> => {
    const req = options.composition;
    if (!req?.enabled) return null;
    const vendor = req.vendor === "auto" ? detectVendor(options.model) : req.vendor;
    if (!vendor) {
      emit({ type: "step", group: "composition", id: "vendor", label: "渠道成分检测", state: "failed", detail: "无法从模型名判断厂商，请手动选择渠道类型" });
      return null;
    }
    const selected = req.selected[vendor] ?? defaultSelection(vendor);
    const cases = CASES[vendor].filter((d) => selected.includes(d.id));
    if (!cases.length) return null;
    let cfetch = fetchBase;
    if (vendor === "gemini") cfetch = fetchBase.replace(/\/v1$/, "/v1beta");
    const ref = req.ref ? { ...req.ref, fetchBase: vendor === "gemini" ? req.ref.fetchBase.replace(/\/v1$/, "/v1beta") : req.ref.fetchBase } : undefined;
    // An auto run that fell through to a later protocol has proven the earlier ones unavailable.
    const lock = options.protocol !== "auto" ? options.protocol : attempted.length > 1 ? protocol : null;
    const ctx = new Ctx(vendor, options.model, req.mode, options.baseUrl, cfetch, options.apiKey, pool, signal, ref, req.secondModel || undefined, req.allowNative ? null : lock, lock ?? protocol);
    ctx.state.set("ladderMax", req.ladderMax);
    emit({ type: "stage", stage: "composition", message: `${VENDOR_LABEL[vendor]} 成分检测（${cases.length} 项）`, model: options.model });
    const results = await runCases(ctx, cases, (r) => {
      const d = cases.find((x) => x.id === r.id)!;
      if ("running" in r) emit({ type: "step", group: "composition", id: r.id, label: d.title, state: "running" });
      else emit({ type: "step", group: "composition", id: r.id, label: d.title, state: r.status === "fail" ? "failed" : "done", detail: r.summary.slice(0, 80) });
    });
    compositionRequests = ctx.requests;
    return summarize(ctx, results);
  };
  let compositionRequests = 0;

  const composition = await compositionTask();
  if (signal?.aborted) throw new Error("检测已取消");

  return {
    startedAt,
    finishedAt: new Date().toISOString(),
    target: { host: displayHost, protocol, model: options.model },
    protocolDetection: { attempted, chosen: protocol, auto: options.protocol === "auto", source: options.protocolSource, locked: options.protocol !== "auto" || attempted.length > 1 },
    composition,
    overall: overallScore(composition),
    totals: {
      requests: (options.protocol === "auto" ? attempted.length : 0) + compositionRequests,
      durationMs: Date.now() - started,
    },
  };
}

/** Keep the critical-issue cap when summarizing the channel composition score. */
export function overallScore(comp: CompositionReport | null): CheckReport["overall"] {
  const score = !comp || comp.verdict === "unknown" ? null : comp.verdict === "fake" && comp.score !== null ? Math.min(comp.score, 40) : comp.score;
  const level = score === null ? "unknown" : score >= 80 ? "good" : score >= 55 ? "warn" : "bad";
  return { score, level, summary: comp ? `成分检测：${comp.verdictText}${comp.score !== null ? `（${comp.score} 分）` : ""}` : "未执行任何检测" };
}

/** Runs the whole suite on every requested model, sharing one concurrency limit across all of them. */
export async function runMulti(
  options: CheckOptions,
  fetchBase: string,
  displayHost: string,
  emit: (event: ProgressEvent) => void,
  signal?: AbortSignal,
): Promise<MultiReport> {
  const startedAt = new Date().toISOString();
  const models = options.models.length ? options.models : [options.model];
  const pool = limiter(Math.max(1, Math.min(32, options.concurrency)));
  const reports: CheckReport[] = [];
  const errors: { model: string; message: string }[] = [];
  await Promise.all(
    models.map(async (model) => {
      const tagged = (e: ProgressEvent) => emit(e.type === "stage" || e.type === "step" ? { ...e, model } : e);
      try {
        const report = await runCheck({ ...options, model }, fetchBase, displayHost, tagged, signal, pool);
        reports.push(report);
        emit({ type: "model", model });
      } catch (error) {
        errors.push({ model, message: (error as Error).message });
        emit({ type: "model", model, error: (error as Error).message });
      }
    }),
  );
  reports.sort((a, b) => models.indexOf(a.target.model) - models.indexOf(b.target.model));
  return { startedAt, finishedAt: new Date().toISOString(), host: displayHost, reports, errors };
}
