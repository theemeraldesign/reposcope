const encoder = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = env.APP_ORIGIN || "*";
  return {
    "access-control-allow-origin": allowed === "*" ? "*" : origin === allowed ? allowed : "null",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type, X-GitHub-Delivery, X-GitHub-Event, X-Hub-Signature-256",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

function bearer(request) {
  const value = request.headers.get("Authorization");
  return value?.startsWith("Bearer ") ? value.slice(7) : null;
}

async function getUser(token, env) {
  const response = await fetch(new URL("/auth/v1/user", env.SUPABASE_URL), {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;
  return await response.json();
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let i = 0; i < left.length; i += 1) result |= left[i] ^ right[i];
  return result === 0;
}

async function createState(userId, secret) {
  const payload = base64Url(encoder.encode(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 600, nonce: crypto.randomUUID() })));
  const signature = base64Url(await hmac(payload, secret));
  return `${payload}.${signature}`;
}

async function verifyState(state, secret) {
  const [payload, signature, extra] = state.split(".");
  if (!payload || !signature || extra) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(signature)) return null;
  let supplied;
  try { supplied = decodeBase64Url(signature); } catch { return null; }
  const expected = await hmac(payload, secret);
  if (!constantTimeEqual(expected, supplied)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
    if (!data.sub || !data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

function pkcs1ToPkcs8(pem) {
  const body = pem.replace(/-----BEGIN RSA PRIVATE KEY-----|-----END RSA PRIVATE KEY-----|\s/g, "");
  const pkcs1 = decodeBase64Url(body.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, ""));
  const length = pkcs1.length;
  if (length > 65535) throw new Error("GitHub private key is too large");
  const prefix = new Uint8Array([
    0x30, 0x82, ((length + 22) >> 8) & 255, (length + 22) & 255,
    0x02, 0x01, 0x00,
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00,
    0x04, 0x82, (length >> 8) & 255, length & 255,
  ]);
  const output = new Uint8Array(prefix.length + pkcs1.length);
  output.set(prefix);
  output.set(pkcs1, prefix.length);
  return output;
}

async function createAppJwt(env) {
  const pem = env.GITHUB_PRIVATE_KEY;
  const keyBytes = pem.includes("BEGIN RSA PRIVATE KEY")
    ? pkcs1ToPkcs8(pem)
    : decodeBase64Url(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, ""));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: env.GITHUB_APP_ID })));
  const unsigned = `${header}.${payload}`;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(unsigned)));
  return `${unsigned}.${base64Url(signature)}`;
}

async function supabaseAdmin(path, env, options = {}) {
  const response = await fetch(new URL(path, env.SUPABASE_URL), {
    ...options,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  return response;
}

async function handleInstall(request, env, cors) {
  if (!env.GITHUB_APP_SLUG || !env.GITHUB_STATE_SECRET) {
    return json({ error: "GITHUB_APP_CONFIGURATION_MISSING" }, 503, cors);
  }
  const token = bearer(request);
  if (!token) return json({ error: "AUTHENTICATION_REQUIRED" }, 401, cors);
  const user = await getUser(token, env);
  if (!user) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401, cors);
  const state = await createState(user.id, env.GITHUB_STATE_SECRET);
  const target = new URL(`https://github.com/apps/${encodeURIComponent(env.GITHUB_APP_SLUG)}/installations/new`);
  target.searchParams.set("state", state);
  return json({ installationUrl: target.toString() }, 200, cors);
}

async function handleSetup(request, env, cors) {
  const url = new URL(request.url);
  const installationId = Number(url.searchParams.get("installation_id"));
  const state = url.searchParams.get("state") || "";
  if (!Number.isSafeInteger(installationId) || installationId <= 0) return json({ error: "INVALID_INSTALLATION_ID" }, 400, cors);
  if (!env.GITHUB_STATE_SECRET || !env.GITHUB_APP_ID || !env.GITHUB_PRIVATE_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "GITHUB_INSTALLATION_CONFIGURATION_MISSING" }, 503, cors);
  }
  const stateData = await verifyState(state, env.GITHUB_STATE_SECRET);
  if (!stateData) return json({ error: "INVALID_OR_EXPIRED_STATE" }, 400, cors);

  const appJwt = await createAppJwt(env);
  const installationResponse = await fetch(`https://api.github.com/app/installations/${installationId}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${appJwt}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "RepoScope",
    },
  });
  if (!installationResponse.ok) return json({ error: "GITHUB_INSTALLATION_LOOKUP_FAILED" }, 502, cors);
  const installation = await installationResponse.json();
  const accountLogin = installation.account?.login;
  const accountType = installation.account?.type;
  if (!accountLogin || !["User", "Organization"].includes(accountType)) {
    return json({ error: "GITHUB_INSTALLATION_ACCOUNT_INVALID" }, 502, cors);
  }

  const tokenResponse = await fetch(`https://api.github.com/app/installations/${installationId}/access_tokens`, {
    method: "POST",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${appJwt}`,
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
      "user-agent": "RepoScope",
    },
    body: "{}",
  });
  if (!tokenResponse.ok) return json({ error: "GITHUB_INSTALLATION_TOKEN_FAILED" }, 502, cors);
  const installationToken = (await tokenResponse.json()).token;
  const discoveredRepositories = [];
  for (let page = 1; page <= 10; page += 1) {
    const response = await fetch(`https://api.github.com/installation/repositories?per_page=100&page=${page}`, {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${installationToken}`,
        "x-github-api-version": "2022-11-28",
        "user-agent": "RepoScope",
      },
    });
    if (!response.ok) return json({ error: "GITHUB_REPOSITORY_SYNC_FAILED" }, 502, cors);
    const data = await response.json();
    const batch = data.repositories || [];
    discoveredRepositories.push(...batch);
    if (batch.length < 100) break;
  }

  const saved = await supabaseAdmin("/rest/v1/github_installations?on_conflict=installation_id", env, {
    method: "POST",
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      user_id: stateData.sub,
      installation_id: installationId,
      account_login: accountLogin,
      account_type: accountType,
    }),
  });
  if (!saved.ok) {
    console.error("Could not persist GitHub installation", saved.status, await saved.text());
    return json({ error: "INSTALLATION_SAVE_FAILED" }, 502, cors);
  }

  const syncTimestamp = new Date().toISOString();
  const repositoryRows = discoveredRepositories.map((repo) => ({
    owner_id: stateData.sub,
    github_repo_id: repo.id,
    installation_id: installationId,
    full_name: repo.full_name,
    owner_login: repo.owner?.login || accountLogin,
    name: repo.name,
    description: repo.description,
    visibility: repo.visibility === "public" ? "public" : "private",
    default_branch: repo.default_branch,
    is_archived: Boolean(repo.archived),
    last_synced_at: syncTimestamp,
    updated_at: syncTimestamp,
  }));
  if (repositoryRows.length) {
    const synced = await supabaseAdmin("/rest/v1/repositories?on_conflict=owner_id,github_repo_id", env, {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(repositoryRows),
    });
    if (!synced.ok) {
      console.error("Could not sync GitHub repositories", synced.status, await synced.text());
      return json({ error: "REPOSITORY_SYNC_FAILED" }, 502, cors);
    }
  }

  const appOrigin = env.APP_ORIGIN && env.APP_ORIGIN !== "*" ? env.APP_ORIGIN : "https://reposcope-cvr.pages.dev";
  const destination = new URL("/?github=connected", appOrigin).toString();
  return destination
    ? Response.redirect(destination, 302)
    : json({ connected: true, account: accountLogin, repositoriesSynced: repositoryRows.length }, 200, cors);
}

async function verifyWebhook(body, signature, secret) {
  if (!signature?.startsWith("sha256=")) return false;
  const expected = await hmac(body, secret);
  const suppliedHex = signature.slice(7);
  if (!/^[a-f0-9]{64}$/i.test(suppliedHex)) return false;
  const supplied = Uint8Array.from(suppliedHex.match(/.{2}/g), (byte) => parseInt(byte, 16));
  return constantTimeEqual(expected, supplied);
}

async function handleAnalysisRequest(request, env, cors) {
  if (!env.EVENTS_QUEUE || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "ANALYSIS_QUEUE_CONFIGURATION_MISSING" }, 503, cors);
  }
  const token = bearer(request);
  if (!token) return json({ error: "AUTHENTICATION_REQUIRED" }, 401, cors);
  const user = await getUser(token, env);
  if (!user) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401, cors);

  const url = new URL(request.url);
  const repositoryId = url.pathname.split("/").filter(Boolean).at(-2);
  if (!/^[0-9a-f-]{36}$/i.test(repositoryId || "")) return json({ error: "INVALID_REPOSITORY_ID" }, 400, cors);

  const lookup = await supabaseAdmin(
    "/rest/v1/repositories?select=id,owner_id,installation_id,full_name,owner_login,name&id=eq." + encodeURIComponent(repositoryId) + "&owner_id=eq." + encodeURIComponent(user.id),
    env
  );
  const repository = await lookup.json().catch(() => []);
  if (!lookup.ok) return json({ error: "REPOSITORY_LOOKUP_FAILED" }, 502, cors);
  if (!Array.isArray(repository) || !repository[0]) return json({ error: "REPOSITORY_NOT_FOUND" }, 404, cors);
  if (!repository[0].installation_id) return json({ error: "GITHUB_INSTALLATION_MISSING" }, 409, cors);

  const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const staleUpdate = await supabaseAdmin(
    "/rest/v1/analysis_runs?repository_id=eq." + encodeURIComponent(repositoryId) + "&status=in.(queued,running)&created_at=lt." + encodeURIComponent(staleBefore),
    env,
    { method: "PATCH", body: JSON.stringify({ status: "failed", error_code: "ANALYSIS_TIMEOUT", completed_at: new Date().toISOString() }) }
  );
  if (!staleUpdate.ok) return json({ error: "ANALYSIS_STALE_RUN_CLEANUP_FAILED" }, 502, cors);

  const activeLookup = await supabaseAdmin(
    "/rest/v1/analysis_runs?select=id,status&repository_id=eq." + encodeURIComponent(repositoryId) + "&status=in.(queued,running)&order=created_at.desc&limit=1",
    env
  );
  if (!activeLookup.ok) return json({ error: "ANALYSIS_STATUS_LOOKUP_FAILED" }, 502, cors);
  const activeRuns = await activeLookup.json().catch(() => []);
  if (Array.isArray(activeRuns) && activeRuns[0]) {
    return json({ analysisRunId: activeRuns[0].id, status: activeRuns[0].status, alreadyRunning: true }, 202, cors);
  }

  const created = await supabaseAdmin("/rest/v1/analysis_runs", env, {
    method: "POST",
    headers: { prefer: "return=representation" },
    body: JSON.stringify({ repository_id: repositoryId, requested_by: user.id, status: "queued" }),
  });
  if (!created.ok) return json({ error: "ANALYSIS_CREATE_FAILED" }, 502, cors);
  const rows = await created.json().catch(() => []);
  const analysisRun = rows[0];
  if (!analysisRun?.id) return json({ error: "ANALYSIS_CREATE_FAILED" }, 502, cors);

  try {
    await env.EVENTS_QUEUE.send({
      version: 1,
      analysisRunId: analysisRun.id,
      repositoryId,
      owner: repository[0].owner_login,
      repository: repository[0].name,
      installationId: repository[0].installation_id,
      requestedBy: user.id,
    });
  } catch (error) {
    await supabaseAdmin("/rest/v1/analysis_runs?id=eq." + encodeURIComponent(analysisRun.id), env, {
      method: "PATCH",
      body: JSON.stringify({ status: "failed", error_code: "QUEUE_DELIVERY_FAILED", completed_at: new Date().toISOString() }),
    });
    console.error("Could not enqueue analysis", error.message);
    return json({ error: "ANALYSIS_QUEUE_DELIVERY_FAILED" }, 502, cors);
  }
  return json({ analysisRunId: analysisRun.id, status: "queued" }, 202, cors);
}

async function sha256Hex(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function handleShareReport(request, env, cors, reportId) {
  const token = bearer(request);
  if (!token) return json({ error: "AUTHENTICATION_REQUIRED" }, 401, cors);
  const user = await getUser(token, env);
  if (!user) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401, cors);
  let body;
  try { body = await request.json(); } catch { return json({ error: "INVALID_REQUEST_BODY" }, 400, cors); }
  const lookup = await supabaseAdmin("/rest/v1/reports?select=id&id=eq." + encodeURIComponent(reportId) + "&owner_id=eq." + encodeURIComponent(user.id), env);
  if (!lookup.ok) return json({ error: "REPORT_LOOKUP_FAILED" }, 502, cors);
  const rows = await lookup.json().catch(() => []);
  if (!Array.isArray(rows) || !rows[0]) return json({ error: "REPORT_NOT_FOUND" }, 404, cors);

  if (body.enabled === false) {
    const revoked = await supabaseAdmin("/rest/v1/reports?id=eq." + encodeURIComponent(reportId) + "&owner_id=eq." + encodeURIComponent(user.id), env, {
      method: "PATCH", headers: { prefer: "return=minimal" },
      body: JSON.stringify({ visibility: "private", share_token_hash: null, updated_at: new Date().toISOString() }),
    });
    if (!revoked.ok) return json({ error: "REPORT_SHARE_REVOKE_FAILED" }, 502, cors);
    return json({ shared: false }, 200, cors);
  }

  const shareToken = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const shareHash = await sha256Hex(shareToken);
  const updated = await supabaseAdmin("/rest/v1/reports?id=eq." + encodeURIComponent(reportId) + "&owner_id=eq." + encodeURIComponent(user.id), env, {
    method: "PATCH", headers: { prefer: "return=minimal" },
    body: JSON.stringify({ visibility: "public", share_token_hash: shareHash, updated_at: new Date().toISOString() }),
  });
  if (!updated.ok) return json({ error: "REPORT_SHARE_CREATE_FAILED" }, 502, cors);
  const origin = env.APP_ORIGIN && env.APP_ORIGIN !== "*" ? env.APP_ORIGIN : "https://getreposcope.cc.cd";
  return json({ shared: true, url: origin + "/shared/" + shareToken }, 200, cors);
}

async function handleGetSharedReport(token, env, cors) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token || "")) return json({ error: "SHARED_REPORT_NOT_FOUND" }, 404, cors);
  const shareHash = await sha256Hex(token);
  const response = await supabaseAdmin("/rest/v1/reports?select=title,report_data,created_at,visibility&share_token_hash=eq." + encodeURIComponent(shareHash) + "&visibility=eq.public&limit=1", env);
  if (!response.ok) return json({ error: "SHARED_REPORT_LOOKUP_FAILED" }, 502, cors);
  const rows = await response.json().catch(() => []);
  if (!Array.isArray(rows) || !rows[0]) return json({ error: "SHARED_REPORT_NOT_FOUND" }, 404, cors);
  return json({ report: rows[0] }, 200, { ...cors, "cache-control": "no-store" });
}

async function handleWebhook(request, env, cors) {
  if (!env.GITHUB_WEBHOOK_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "WEBHOOK_CONFIGURATION_MISSING" }, 503, cors);
  }
  const body = await request.text();
  if (!(await verifyWebhook(body, request.headers.get("X-Hub-Signature-256"), env.GITHUB_WEBHOOK_SECRET))) {
    return json({ error: "INVALID_WEBHOOK_SIGNATURE" }, 401, cors);
  }
  const deliveryId = request.headers.get("X-GitHub-Delivery");
  const eventType = request.headers.get("X-GitHub-Event");
  if (!deliveryId || !eventType) return json({ error: "WEBHOOK_HEADERS_MISSING" }, 400, cors);
  let payload;
  try { payload = JSON.parse(body); } catch { return json({ error: "INVALID_WEBHOOK_JSON" }, 400, cors); }

  const saved = await supabaseAdmin("/rest/v1/webhook_deliveries?on_conflict=delivery_id", env, {
    method: "POST",
    headers: { prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({
      delivery_id: deliveryId,
      event_type: eventType,
      installation_id: payload.installation?.id ?? null,
      payload,
    }),
  });
  if (!saved.ok) return json({ error: "WEBHOOK_PERSISTENCE_FAILED" }, 502, cors);
  const inserted = await saved.json().catch(() => []);
  const isNewDelivery = Array.isArray(inserted) && inserted.length > 0;

  if (env.EVENTS_QUEUE) {
    try {
      await env.EVENTS_QUEUE.send({ version: 1, deliveryId, eventType, installationId: payload.installation?.id ?? null });
    } catch (error) {
      console.error("Could not enqueue GitHub webhook delivery", error.message);
      return json({ error: "WEBHOOK_QUEUE_DELIVERY_FAILED" }, 502, cors);
    }
  }
  return json({ accepted: true, duplicate: !isNewDelivery }, 202, cors);
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method === "GET" && url.pathname === "/health") {
      return json({
        service: "reposcope-api",
        status: "ok",
        configured: Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY),
        integrations: {
          githubApp: Boolean(env.GITHUB_APP_SLUG && env.GITHUB_APP_ID && env.GITHUB_PRIVATE_KEY),
          webhook: Boolean(env.GITHUB_WEBHOOK_SECRET),
          eventQueue: Boolean(env.EVENTS_QUEUE),
        },
      }, 200, cors);
    }

    if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) {
      return json({ error: "API_CONFIGURATION_MISSING" }, 503, cors);
    }

    if (request.method === "GET" && url.pathname === "/v1/me") {
      const token = bearer(request);
      if (!token) return json({ error: "AUTHENTICATION_REQUIRED" }, 401, cors);
      const user = await getUser(token, env);
      if (!user) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401, cors);
      return json({ user: { id: user.id, email: user.email ?? null } }, 200, cors);
    }

    if (request.method === "POST" && /^\/v1\/repositories\/[0-9a-f-]+\/analyze$/i.test(url.pathname)) return handleAnalysisRequest(request, env, cors);
    const shareRoute = url.pathname.match(/^\/v1\/reports\/([0-9a-f-]+)\/share$/i);
    if (request.method === "POST" && shareRoute) return handleShareReport(request, env, cors, shareRoute[1]);
    const sharedRoute = url.pathname.match(/^\/v1\/shared-reports\/([A-Za-z0-9_-]+)$/);
    if (request.method === "GET" && sharedRoute) return handleGetSharedReport(sharedRoute[1], env, cors);

    if (request.method === "GET" && url.pathname === "/v1/repositories") {
      const token = bearer(request);
      if (!token) return json({ error: "AUTHENTICATION_REQUIRED" }, 401, cors);
      const user = await getUser(token, env);
      if (!user) return json({ error: "INVALID_OR_EXPIRED_SESSION" }, 401, cors);
      const endpoint = new URL("/rest/v1/repositories", env.SUPABASE_URL);
      endpoint.searchParams.set("select", "id,full_name,description,visibility,default_branch,is_archived,last_synced_at,updated_at");
      endpoint.searchParams.set("order", "updated_at.desc");
      const response = await fetch(endpoint, {
        headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
      });
      return new Response(await response.text(), {
        status: response.status,
        headers: { ...cors, "content-type": response.headers.get("content-type") || "application/json" },
      });
    }

    if (request.method === "GET" && url.pathname === "/auth/github/install") return handleInstall(request, env, cors);
    if (request.method === "GET" && url.pathname === "/auth/github/setup") return handleSetup(request, env, cors);
    if (request.method === "POST" && url.pathname === "/webhooks/github") return handleWebhook(request, env, cors);

    return json({ error: "NOT_FOUND" }, 404, cors);
  },
};
