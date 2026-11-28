(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory();
  ns.Sanitize = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const GITHUB_USERNAME_RE =
    /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

  const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
  const CONTROL_CHARS_GLOBAL_RE = /[\u0000-\u001f\u007f]+/g;
  const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/;
  const EXPLICIT_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
  const HOST_PORT_RE = /^([\p{L}\p{M}\p{N}.-]+):(\d{1,5})(?:[/?#]|$)/u;
  const AUTHORITY_HOST_PORT_RE = /^[\p{L}\p{M}\p{N}.-]+(?::\d{1,5})?$/u;
  const EXPLICIT_URL_WITH_SLASHES_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i;
  const GITHUB_DOMAIN_PREFIX_RE = /^(?:www\.|api\.|gist\.)?github\.com(?:\/|$|\?|#)/i;
  const ALLOWED_GITHUB_HOSTS = new Set([
    "github.com",
    "www.github.com",
    "gist.github.com",
    "api.github.com",
  ]);
  const RESERVED_GITHUB_PATHS = new Set([
    "settings",
    "explore",
    "trending",
    "topics",
    "collections",
    "events",
    "sponsors",
    "about",
    "features",
    "enterprise",
    "pricing",
    "login",
    "signup",
    "join",
    "search",
    "marketplace",
    "apps",
    "notifications",
    "issues",
    "pulls",
    "codespaces",
    "new",
    "import",
    "organizations",
    "orgs",
    "users",
    "site",
    "security",
    "contact",
    "readme",
    "customer-stories",
    "solutions",
    "resources",
  ]);

  function isValidGithubUsername(username) {
    return typeof username === "string" && GITHUB_USERNAME_RE.test(username);
  }

  function decodeSegmentSafe(segment) {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  }

  function isInvalidDecodedSegment(segment) {
    return (
      !segment ||
      CONTROL_CHARS_RE.test(segment) ||
      ZERO_WIDTH_RE.test(segment) ||
      /\s/.test(segment) ||
      segment.includes("/") ||
      segment.includes("\\")
    );
  }

  function extractUsername(input) {
    if (typeof input !== "string") {
      return "";
    }
    if (CONTROL_CHARS_RE.test(input) || ZERO_WIDTH_RE.test(input)) {
      return "";
    }

    let raw = input.trim();
    if (!raw) {
      return "";
    }

    const looksLikeUrlOrDomain =
      EXPLICIT_URL_WITH_SLASHES_RE.test(raw) ||
      GITHUB_DOMAIN_PREFIX_RE.test(raw);

    if (!looksLikeUrlOrDomain && raw.startsWith("@")) {
      raw = raw.slice(1).trim();
      if (!raw) {
        return "";
      }
    }

    if (/\s/.test(raw)) {
      return "";
    }

    if (
      EXPLICIT_URL_WITH_SLASHES_RE.test(raw) ||
      GITHUB_DOMAIN_PREFIX_RE.test(raw)
    ) {
      const candidateUrl = EXPLICIT_URL_WITH_SLASHES_RE.test(raw)
        ? raw
        : "https://" + raw;
      let parsed;
      try {
        parsed = new URL(candidateUrl);
      } catch {
        return "";
      }

      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "";
      }

      if (parsed.username || parsed.password) {
        return "";
      }

      const host = parsed.hostname.toLowerCase();
      if (!ALLOWED_GITHUB_HOSTS.has(host)) {
        return "";
      }

      const rawSegments = parsed.pathname.split("/").filter(Boolean);
      if (rawSegments.length === 0) {
        return "";
      }

      const first = decodeSegmentSafe(rawSegments[0]);
      if (isInvalidDecodedSegment(first)) {
        return "";
      }

      const firstLower = first.toLowerCase();
      if (host === "api.github.com") {
        if ((firstLower === "users" || firstLower === "orgs") && rawSegments[1]) {
          const second = decodeSegmentSafe(rawSegments[1]);
          if (isInvalidDecodedSegment(second)) {
            return "";
          }
          const candidate = second.startsWith("@") ? second.slice(1) : second;
          if (!candidate || RESERVED_GITHUB_PATHS.has(candidate.toLowerCase())) {
            return "";
          }
          return candidate;
        }
        return "";
      }

      if ((firstLower === "orgs" || firstLower === "users") && rawSegments[1]) {
        const second = decodeSegmentSafe(rawSegments[1]);
        if (isInvalidDecodedSegment(second)) {
          return "";
        }
        const candidate = second.startsWith("@") ? second.slice(1) : second;
        if (!candidate || RESERVED_GITHUB_PATHS.has(candidate.toLowerCase())) {
          return "";
        }
        return candidate;
      }

      if (RESERVED_GITHUB_PATHS.has(firstLower)) {
        return "";
      }

      const candidate = first.startsWith("@") ? first.slice(1) : first;
      if (!candidate || RESERVED_GITHUB_PATHS.has(candidate.toLowerCase())) {
        return "";
      }
      return candidate;
    }

    if (EXPLICIT_SCHEME_RE.test(raw) || /[@:]/.test(raw)) {
      return "";
    }

    if (raw.startsWith("/") || raw.startsWith("\\")) {
      return "";
    }

    if (raw.includes("/")) {
      const head = raw.split("/")[0];
      if (!head || RESERVED_GITHUB_PATHS.has(head.toLowerCase())) {
        return "";
      }
      return head;
    }

    return raw;
  }

  function parseGithubInput(input) {
    if (typeof input !== "string" || !input.trim()) {
      return {
        ok: false,
        username: "",
        error:
          "Vui lòng nhập GitHub username hoặc URL profile (ví dụ: HTL2910 hoặc https://github.com/HTL2910).",
      };
    }

    const candidate = extractUsername(input);
    if (!candidate || !isValidGithubUsername(candidate)) {
      return {
        ok: false,
        username: "",
        error:
          "Username hoặc URL GitHub không hợp lệ. Chỉ hỗ trợ tài khoản GitHub (1–39 ký tự chữ, số hoặc dấu gạch ngang đơn).",
      };
    }

    return {
      ok: true,
      username: candidate,
      error: null,
    };
  }

  function safeHttpUrl(rawUrl) {
    if (typeof rawUrl !== "string") {
      return "";
    }
    if (CONTROL_CHARS_RE.test(rawUrl) || ZERO_WIDTH_RE.test(rawUrl)) {
      return "";
    }

    const trimmed = rawUrl.trim();
    if (!trimmed || /\s/.test(trimmed)) {
      return "";
    }
    if (trimmed.startsWith("/") || trimmed.startsWith("\\")) {
      return "";
    }

    let candidate;
    const hostPortMatch = trimmed.match(HOST_PORT_RE);
    const hasHostPortDot =
      hostPortMatch &&
      (hostPortMatch[1].toLowerCase() === "localhost" ||
        (hostPortMatch[1].includes(".") &&
          !hostPortMatch[1].startsWith(".") &&
          !hostPortMatch[1].endsWith(".") &&
          !hostPortMatch[1].includes("..")));

    if (/^https?:\/\//i.test(trimmed)) {
      candidate = trimmed;
    } else if (hasHostPortDot) {
      const portNum = Number(hostPortMatch[2]);
      if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        return "";
      }
      const authority = trimmed.split(/[/?#]/)[0];
      if (!AUTHORITY_HOST_PORT_RE.test(authority)) {
        return "";
      }
      candidate = "https://" + trimmed;
    } else if (EXPLICIT_SCHEME_RE.test(trimmed)) {
      return "";
    } else {
      const authority = trimmed.split(/[/?#]/)[0];
      if (!authority || /[%\\@]/.test(authority)) {
        return "";
      }
      if (!AUTHORITY_HOST_PORT_RE.test(authority)) {
        return "";
      }
      const colonIdx = authority.indexOf(":");
      const hostPart = colonIdx >= 0 ? authority.slice(0, colonIdx) : authority;
      const portPart = colonIdx >= 0 ? authority.slice(colonIdx + 1) : "";
      if (portPart) {
        const portNum = Number(portPart);
        if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
          return "";
        }
      }
      const lowerHost = hostPart.toLowerCase();
      const hasValidDomainDot =
        lowerHost.includes(".") &&
        !lowerHost.startsWith(".") &&
        !lowerHost.endsWith(".") &&
        !lowerHost.includes("..");
      if (lowerHost !== "localhost" && !hasValidDomainDot) {
        return "";
      }
      candidate = "https://" + trimmed;
    }

    try {
      const parsed = new URL(candidate);
      if (
        (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
        !parsed.hostname ||
        parsed.username ||
        parsed.password
      ) {
        return "";
      }
      return parsed.href;
    } catch {
      return "";
    }
  }

  function cleanText(value, maxLen) {
    if (value === null || value === undefined) {
      return "";
    }
    const text = String(value)
      .replace(CONTROL_CHARS_GLOBAL_RE, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (
      typeof maxLen === "number" &&
      Number.isFinite(maxLen) &&
      maxLen > 0 &&
      text.length > maxLen
    ) {
      const intMax = Math.floor(maxLen);
      if (intMax <= 1) {
        return "…";
      }
      const limit = intMax - 1;
      let slice = text.slice(0, limit);
      const lastSpace = slice.lastIndexOf(" ");
      if (lastSpace > Math.floor(limit * 0.5)) {
        slice = slice.slice(0, lastSpace);
      }
      slice = slice.replace(/[,;:\-—|/ ]+$/u, "");
      return (slice || text.slice(0, limit)) + "…";
    }

    return text;
  }

  function decodeBase64Utf8(base64Str) {
    if (typeof base64Str !== "string") {
      return "";
    }
    let compact = base64Str.replace(/\s+/g, "");
    if (!compact) {
      return "";
    }

    compact = compact.replace(/-/g, "+").replace(/_/g, "/");
    if (compact.length % 4 === 1) {
      return "";
    }

    const padLen = (4 - (compact.length % 4)) % 4;
    const padded = compact + "=".repeat(padLen);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(padded)) {
      return "";
    }

    try {
      let bytes;
      if (typeof atob === "function") {
        const binary = atob(padded);
        bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
      } else if (typeof Buffer === "function") {
        bytes = Uint8Array.from(Buffer.from(padded, "base64"));
      } else {
        return "";
      }

      if (typeof TextDecoder === "function") {
        return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
      }
      if (typeof Buffer === "function") {
        return Buffer.from(bytes).toString("utf8");
      }
      return "";
    } catch {
      return "";
    }
  }

  return {
    extractUsername,
    isValidGithubUsername,
    parseGithubInput,
    safeHttpUrl,
    cleanText,
    decodeBase64Utf8,
  };
});
