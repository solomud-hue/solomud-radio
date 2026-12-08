const ALLOWED_REASONS = {
  no_sound: "Нет звука",
  stream_error: "Ошибка потока",
  wrong_station: "Не та станция",
  other: "Другое"
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function isTrustedOrigin(request) {
  const requestUrl = new URL(request.url);
  const requestHost = requestUrl.hostname;
  const origin = request.headers.get("Origin");
  const referer = request.headers.get("Referer");

  if (!requestHost || (requestUrl.protocol !== "https:" && requestHost !== "localhost" && requestHost !== "127.0.0.1")) return false;
  if (!origin && !referer) return false;

  for (const value of [origin, referer]) {
    if (!value) continue;
    try {
      const source = new URL(value);
      if (source.protocol !== "https:" && !(requestHost === "localhost" && source.protocol === "http:")) return false;
      if (source.hostname !== requestHost) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function onRequestPost({ request, env }) {
  if (!isTrustedOrigin(request)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  }

  if (!env.REPORTS_KV) {
    return jsonResponse({ ok: false, error: "server_not_configured" }, 500);
  }

  if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) {
    return jsonResponse({ ok: false, error: "content_type_required" }, 415);
  }

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > 8192) return jsonResponse({ ok: false, error: "payload_too_large" }, 413);

  let rawBody;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_body" }, 400);
  }
  if (rawBody.length > 8192) return jsonResponse({ ok: false, error: "payload_too_large" }, 413);

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse({ ok: false, error: "invalid_payload" }, 400);
  }

  if (typeof body.website === "string" && body.website.trim()) {
    return jsonResponse({ ok: true, status: "received" }, 200);
  }

  const stationName = typeof body.stationName === "string" ? body.stationName.trim().slice(0, 120) : "";
  const streamUrl = typeof body.streamUrl === "string" ? body.streamUrl.trim().slice(0, 500) : "";
  const country = typeof body.country === "string" ? body.country.trim().slice(0, 32) : "—";
  const reasonKey = typeof body.reason === "string" ? body.reason.trim() : "";
  const rawStationId = typeof body.stationId === "string" ? body.stationId.trim().slice(0, 180) : "";

  if (!stationName || !streamUrl || !Object.hasOwn(ALLOWED_REASONS, reasonKey)) {
    return jsonResponse({ ok: false, error: "validation_failed" }, 400);
  }

  let parsedStream;
  try {
    parsedStream = new URL(streamUrl);
    if (!["http:", "https:"].includes(parsedStream.protocol) || !parsedStream.hostname ||
        parsedStream.username || parsedStream.password) {
      return jsonResponse({ ok: false, error: "invalid_stream_url" }, 400);
    }
  } catch {
    return jsonResponse({ ok: false, error: "invalid_stream_url" }, 400);
  }

  const stationIdentity = rawStationId ? "id:" + rawStationId : "url:" + parsedStream.href;
  const stationKey = await sha256Hex(stationIdentity);
  const dedupKey = "dedup:" + stationKey;

  let existing;
  try {
    existing = await env.REPORTS_KV.get(dedupKey);
  } catch {
    return jsonResponse({ ok: false, error: "storage_unavailable" }, 503);
  }
  if (existing) {
    return jsonResponse({ ok: true, status: "already_reported" }, 200);
  }

  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const reportKey = "report:" + Date.now() + ":" + reportId;
  const report = {
    id: reportId,
    createdAt: now,
    station: stationName,
    country: country || "—",
    reason: reasonKey,
    reasonLabel: ALLOWED_REASONS[reasonKey],
    streamUrl: parsedStream.href,
    stationHash: stationKey
  };

  // KV is eventually consistent; this is best-effort deduplication.
  try {
    await env.REPORTS_KV.put(dedupKey, reportId, { expirationTtl: 900 });
    await env.REPORTS_KV.put(reportKey, JSON.stringify(report), { expirationTtl: 2592000 });
  } catch {
    await env.REPORTS_KV.delete(dedupKey).catch(() => {});
    return jsonResponse({ ok: false, error: "storage_unavailable" }, 503);
  }

  return jsonResponse({ ok: true, status: "received" }, 200);
}
