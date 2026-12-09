import { GET, POST } from "@/lib/mock/route";
import { isWorkersRuntime } from "./runtime";

export const WORKERS_DEMO_ORIGIN = "https://checker-demo.localhost";

export function upstreamFetch(input: string, init: RequestInit): Promise<Response> {
  if (!isWorkersRuntime() || !input.startsWith(WORKERS_DEMO_ORIGIN + "/api/mock/")) {
    return fetch(input, init);
  }

  // Run the local demo handler directly. A Worker cannot reach a Node loopback port.
  const request = new Request(input, init);
  const path = new URL(input).pathname.slice("/api/mock/".length).split("/").map(decodeURIComponent);
  const context = { params: Promise.resolve({ path }) };
  return request.method === "POST" ? POST(request, context) : GET(request, context);
}
