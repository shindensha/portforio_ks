import { isURLScoped as b, setURLScope as R, getURLScope as w } from "@php-wasm/scopes";
import { portToStream as L } from "@php-wasm/universal";
const C = 25e3;
let U = 0;
function M(e, t, ...n) {
  const s = E();
  return e.postMessage(
    {
      ...t,
      requestId: s
    },
    ...n
  ), s;
}
function E() {
  return ++U;
}
function A(e, t, n = C) {
  return new Promise((s, r) => {
    const o = (d) => {
      d.data.type === "response" && d.data.requestId === t && (e.removeEventListener("message", o), clearTimeout(c), s(d.data.response));
    }, c = setTimeout(() => {
      r(new Error("Request timed out")), e.removeEventListener("message", o);
    }, n);
    e.addEventListener("message", o);
  });
}
function N(e, t) {
  return {
    type: "response",
    requestId: e,
    response: t
  };
}
async function $(e) {
  let t = new URL(e.request.url);
  if (!b(t))
    try {
      const i = new URL(e.request.referrer);
      t = R(t, w(i));
    } catch {
    }
  const n = e.request.headers.get("content-type"), s = e.request.method === "POST" ? new Uint8Array(await e.request.clone().arrayBuffer()) : void 0, r = {};
  for (const i of e.request.headers.entries())
    r[i[0]] = i[1];
  let o;
  try {
    const i = {
      method: "request",
      args: [
        {
          body: s,
          url: t.toString(),
          method: e.request.method,
          headers: {
            ...r,
            Host: t.host,
            // Safari and Firefox don't make the User-Agent header
            // available in the fetch event. Let's add it manually:
            "User-agent": self.navigator.userAgent,
            "Content-type": n
          }
        }
      ]
    }, a = w(t);
    if (a === null)
      throw new Error(
        `The URL ${t.toString()} is not scoped. This should not happen.`
      );
    const h = await H(i, a);
    if (o = await A(self, h), delete o.headers["x-frame-options"], o.headers["content-security-policy"]) {
      const f = o.headers["content-security-policy"].map(
        (l) => x(
          "frame-ancestors",
          l
        )
      ).filter((l) => l.trim().length > 0);
      f.length > 0 ? o.headers["content-security-policy"] = f : delete o.headers["content-security-policy"];
    }
  } catch (i) {
    throw console.error(i, { url: t.toString() }), i;
  }
  if (o.httpStatusCode >= 300 && o.httpStatusCode <= 399 && o.headers.location) {
    const i = w(t);
    let a = new URL(
      o.headers.location[0],
      t.toString()
    );
    return i && !b(a) && (a = R(a, i)), Response.redirect(
      a.toString(),
      o.httpStatusCode
    );
  }
  const c = [101, 103, 204, 205, 304].includes(
    o.httpStatusCode
  );
  let d = null;
  return c || (o.bodyPort ? d = L(o.bodyPort) : d = o.bytes), new Response(d, {
    headers: o.headers,
    status: o.httpStatusCode
  });
}
async function H(e, t) {
  const n = E();
  for (const s of await self.clients.matchAll({
    // Sometimes the client that triggered the current fetch()
    // event is considered uncontrolled in Google Chrome. This
    // only happens on the first few fetches() after the initial
    // registration of the service worker.
    includeUncontrolled: !0
  }))
    s.postMessage({
      ...e,
      /**
       * Attach the scope with a URL starting with `/scope:` to this message.
       *
       * We need this mechanics because this worker broadcasts
       * events to all the listeners across all browser tabs. Scopes
       * helps WASM workers ignore requests meant for other WASM workers.
       */
      scope: t,
      requestId: n
    });
  return n;
}
async function m(e, t) {
  let n;
  return ["GET", "HEAD"].includes(e.method) ? n = void 0 : "body" in t ? n = t.body : !e.bodyUsed && e.body ? n = e.body : n = await e.arrayBuffer(), new Request(t.url || e.url, {
    signal: e.signal,
    body: n,
    method: e.method,
    headers: e.headers,
    referrer: e.referrer,
    referrerPolicy: e.referrerPolicy,
    mode: e.mode === "navigate" ? "same-origin" : e.mode,
    credentials: e.credentials,
    cache: e.cache,
    redirect: e.redirect,
    integrity: e.integrity,
    /**
     * Infer the duplex value in a way that's consistent across browsers. Web browsers
     * only support 'half' as of January 2026, but other values may be supported in the future.
     * Unfortunately, also as of January 2026, we cannot read the duplex value directly from the
     * request object:
     *
     * > Although duplex can be passed as an option when constructing a Request,
     * > it is not currently exposed as a readable property on the resulting Request
     * > object in all browsers.
     *
     * See MDN: https://developer.mozilla.org/en-US/docs/Web/API/Request/duplex
     */
    ...n instanceof ReadableStream && { duplex: "half" },
    ...t
  });
}
let u;
const j = {
  resetStreamBodySupported() {
    u = void 0;
  },
  setStreamBodySupported(e) {
    u = e;
  }
};
async function P() {
  if (u !== void 0)
    return u;
  try {
    const e = new ReadableStream({
      start(t) {
        t.close();
      }
    });
    await fetch("data:,", {
      method: "POST",
      body: e,
      duplex: "half"
    }), u = !0;
  } catch {
    u = !1;
  }
  return u;
}
function W(e) {
  const t = {};
  return e.headers.forEach((n, s) => {
    t[s] = n;
  }), t;
}
function x(e, t) {
  const n = /^[\u{9}\u{A}\u{C}\u{D}\u{20}]+/u, s = /[\u{9}\u{A}\u{C}\u{D}\u{20}]+$/u, r = /[\u{9}\u{A}\u{C}\u{D}\u{20}]/u;
  return t.split(";").filter((o) => {
    const c = o.replace(n, "").replace(s, ""), [d] = c.split(
      r,
      // The directive name is the first token.
      1
    );
    return d.toLowerCase() !== e.toLowerCase();
  }).join(";");
}
class v extends Error {
  constructor(t, n, s) {
    super(
      `Could not fetch ${t} – your network appears to be blocking this request (HTTP ${n}). This often happens on school, university, or corporate networks. Try switching to a different network or using a VPN.`
    ), this.name = "FirewallInterferenceError", this.url = t, this.status = n, this.statusText = s;
  }
}
const O = "X-Playground-Cors-Proxy", S = /* @__PURE__ */ new Map([
  [
    "api.anthropic.com",
    {
      "anthropic-dangerous-direct-browser-access": "true"
    }
  ],
  ["api.openai.com", {}],
  ["generativelanguage.googleapis.com", {}]
]);
async function F(e, t, n, s) {
  var i;
  let r = typeof e == "string" ? new Request(e, t) : e;
  const o = s ? new URL(s) : null;
  let c = o ? new URL(r.url, o) : new URL(r.url);
  if (D(c))
    return c.protocol === "http:" && r.body && (r = await m(r, {
      body: await B(r),
      keepalive: r.keepalive
    })), await fetch(r);
  if (q(c))
    return r = await k(
      r,
      c
    ), await fetch(r);
  if (c.protocol === "http:") {
    c.protocol = "https:";
    const a = c.toString();
    r = await m(r, { url: a }), c = new URL(a);
  }
  if (!n)
    return await fetch(r);
  if (o && c.protocol === o.protocol && c.hostname === o.hostname && c.port === o.port && c.pathname.startsWith(o.pathname))
    return await fetch(r);
  const d = r.clone();
  try {
    return await fetch(r);
  } catch {
    const a = new Headers(r.headers), h = ((i = a.get("x-cors-proxy-allowed-request-headers")) == null ? void 0 : i.split(",")) || [], f = h.includes("authorization") || h.includes("cookie"), l = a.get("content-type");
    l && l.toLowerCase().includes("multipart/form-data") && (a.set("x-cors-proxy-content-type", l), a.set("content-type", "application/octet-stream"));
    let p = null;
    const g = r.method.toUpperCase();
    g !== "GET" && g !== "HEAD" && (await P() ? p = d.body : p = await d.arrayBuffer()), p instanceof ReadableStream && new URL(n, import.meta.url).protocol === "http:" && (p = await new Response(p).arrayBuffer());
    const T = await m(r, {
      url: `${n}${r.url}`,
      headers: a,
      body: p,
      ...f && { credentials: "include" }
    }), y = await fetch(T);
    if (!y.headers.has(O))
      throw new v(
        r.url,
        y.status,
        y.statusText
      );
    return y;
  }
}
async function B(e) {
  const { signal: t } = e, n = () => t.reason ?? new DOMException("The request was aborted.", "AbortError");
  if (t.aborted)
    throw n();
  const s = e.body.getReader(), r = () => {
    s.cancel(t.reason).catch(() => {
    });
  };
  t.addEventListener("abort", r, { once: !0 });
  const o = [];
  let c = 0;
  try {
    for (; ; ) {
      const { value: a, done: h } = await s.read();
      if (h)
        break;
      o.push(a.slice()), c += a.byteLength;
    }
  } finally {
    t.removeEventListener("abort", r);
  }
  if (t.aborted)
    throw n();
  const d = new Uint8Array(c);
  let i = 0;
  for (const a of o)
    d.set(a, i), i += a.byteLength;
  return d.buffer;
}
function D(e) {
  return e.hostname === "localhost" || e.hostname === "127.0.0.1" || e.hostname === "[::1]" || e.hostname === "::1";
}
function q(e) {
  return e.protocol === "https:" && S.has(e.hostname);
}
async function k(e, t) {
  const n = S.get(t.hostname);
  if (!n)
    return e;
  const s = new Headers(e.headers);
  for (const [r, o] of Object.entries(n))
    s.has(r) || s.set(r, o);
  return await m(e, {
    headers: s
  });
}
export {
  v as FirewallInterferenceError,
  j as __testing,
  A as awaitReply,
  H as broadcastMessageExpectReply,
  m as cloneRequest,
  $ as convertFetchEventToPHPRequest,
  F as fetchWithCorsProxy,
  E as getNextRequestId,
  W as getRequestHeaders,
  M as postMessageExpectReply,
  x as removeContentSecurityPolicyDirective,
  N as responseTo,
  P as supportsReadableStreamBody
};
