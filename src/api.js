import { getKey } from "./storage.js";

export class ApiError extends Error {
  constructor(message, { status, code, raw } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.raw = raw;
  }
}

function authHeaders() {
  const key = getKey();
  if (!key) throw new ApiError("missing api key", { status: 401, code: "missing_key" });
  return { "x-anthropic-key": key };
}

async function parseError(res) {
  let body = {};
  try {
    body = await res.json();
  } catch {
    /* fall through */
  }
  return new ApiError(body.error || `http ${res.status}`, {
    status: res.status,
    code: body.error,
    raw: body.raw,
  });
}

export async function getModels() {
  const headers = authHeaders();
  const res = await fetch("/api/models", { headers });
  if (!res.ok) throw await parseError(res);
  const body = await res.json();
  return body.models;
}

export async function unfold({ model, prompt }) {
  const headers = { ...authHeaders(), "content-type": "application/json" };
  const res = await fetch("/api/unfold", { method: "POST", headers, body: JSON.stringify({ model, prompt }) });
  if (!res.ok) throw await parseError(res);
  return await res.json();
}

export async function generate({ model, prompt, intent, primState }) {
  const headers = { ...authHeaders(), "content-type": "application/json" };
  const res = await fetch("/api/generate", {
    method: "POST",
    headers,
    body: JSON.stringify({ model, prompt, intent, primState }),
  });
  if (!res.ok) throw await parseError(res);
  const body = await res.json();
  return body.output;
}

export async function generateJson({ model, prompt, intent, primState }) {
  const headers = { ...authHeaders(), "content-type": "application/json" };
  const res = await fetch("/api/generate-json", {
    method: "POST",
    headers,
    body: JSON.stringify({ model, prompt, intent, primState }),
  });
  if (!res.ok) throw await parseError(res);
  const body = await res.json();
  return body.json;
}

export async function decompose({ model, prompt, intent, primState }) {
  const headers = { ...authHeaders(), "content-type": "application/json" };
  const res = await fetch("/api/decompose", {
    method: "POST",
    headers,
    body: JSON.stringify({ model, prompt, intent, primState }),
  });
  if (!res.ok) throw await parseError(res);
  return await res.json();
}
