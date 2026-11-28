(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  let sanitize = ns.Sanitize;
  if (!sanitize && typeof require === "function") {
    sanitize = require("./sanitize.js");
  }
  const api = factory(sanitize);
  ns.GitHubApi = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (Sanitize) {
  "use strict";

  const API_BASE = "https://api.github.com";
  const DEFAULT_MAX_PAGES = 10;

  const profileCache = new Map();
  const enrichmentCache = new Map();

  function getTokenCacheKeyPart(token) {
    if (!token) {
      return "anon";
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < token.length; i += 1) {
      const code = token.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b) >>> 0;
    }
    return (
      h1.toString(16).padStart(8, "0") +
      h2.toString(16).padStart(8, "0")
    );
  }

  function deepClone(value) {
    if (value === null || typeof value !== "object") {
      return value;
    }
    if (typeof structuredClone === "function") {
      try {
        return structuredClone(value);
      } catch {
        // Fallback for non-cloneable or restricted environments
      }
    }
    if (value instanceof Date) {
      return new Date(value.getTime());
    }
    if (Array.isArray(value)) {
      return value.map((item) => deepClone(item));
    }
    const copy = {};
    for (const key of Object.keys(value)) {
      copy[key] = deepClone(value[key]);
    }
    return copy;
  }

  function hasRateLimitData(rl) {
    return Boolean(
      rl &&
        (rl.limit !== null || rl.remaining !== null || rl.resetAt !== null)
    );
  }

  function resolveFetchImpl(opts) {
    if (opts && typeof opts.fetchImpl === "function") {
      return opts.fetchImpl;
    }
    return typeof globalThis.fetch === "function"
      ? globalThis.fetch.bind(globalThis)
      : null;
  }

  class GitHubApiError extends Error {
    constructor({
      code = "HTTP_ERROR",
      status = null,
      resetAt = null,
      remaining = null,
      message = "GitHub API request failed.",
    } = {}) {
      super(message);
      this.name = "GitHubApiError";
      this.code = code;
      this.status = status;
      this.resetAt = resetAt;
      this.remaining = remaining;
    }
  }

  function getHeader(headers, targetName) {
    if (!headers || !targetName) {
      return null;
    }
    const lowerTarget = targetName.toLowerCase();

    if (headers instanceof Map) {
      if (headers.has(targetName)) {
        return headers.get(targetName);
      }
      if (headers.has(lowerTarget)) {
        return headers.get(lowerTarget);
      }
      for (const [k, v] of headers.entries()) {
        if (String(k).toLowerCase() === lowerTarget) {
          return v;
        }
      }
      return null;
    }

    if (typeof headers.get === "function") {
      const direct = headers.get(targetName);
      if (direct !== null && direct !== undefined) {
        return direct;
      }
      const lower = headers.get(lowerTarget);
      return lower !== undefined ? lower : null;
    }

    if (typeof headers === "object") {
      for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === lowerTarget) {
          return headers[key];
        }
      }
    }

    return null;
  }

  function parseHeaderInt(raw) {
    if (raw === null || raw === undefined) {
      return null;
    }
    const str = String(raw).trim();
    if (!str) {
      return null;
    }
    const num = Number(str);
    if (!Number.isFinite(num)) {
      return null;
    }
    return Math.trunc(num);
  }

  function extractRateLimit(headers) {
    const limit = parseHeaderInt(getHeader(headers, "x-ratelimit-limit"));
    const remaining = parseHeaderInt(
      getHeader(headers, "x-ratelimit-remaining")
    );
    const resetSec = parseHeaderInt(getHeader(headers, "x-ratelimit-reset"));
    const resetAt =
      resetSec !== null && resetSec >= 0 ? resetSec * 1000 : null;
    const resetIso =
      resetAt !== null ? new Date(resetAt).toISOString() : null;

    return {
      limit,
      remaining,
      resetAt,
      resetIso,
    };
  }

  function parseLinkHeader(header) {
    if (typeof header !== "string" || !header.trim()) {
      return {};
    }
    const links = {};
    const entryRe = /<([^>]+)>\s*;\s*([^<]+)/g;
    let match;
    while ((match = entryRe.exec(header)) !== null) {
      const url = match[1].trim();
      const params = match[2];
      const relMatch = params.match(/\brel\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s,]+))/i);
      if (!relMatch) {
        continue;
      }
      const relRaw = relMatch[1] || relMatch[2] || relMatch[3] || "";
      const rels = relRaw.trim().split(/\s+/).filter(Boolean);
      for (const rel of rels) {
        links[rel.toLowerCase()] = url;
      }
    }
    return links;
  }

  function buildHeaders(token) {
    const headers = {
      Accept: "application/vnd.github+json",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  function cleanErrorText(text) {
    if (Sanitize && typeof Sanitize.cleanText === "function") {
      return Sanitize.cleanText(text, 160);
    }
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160);
  }

  async function safeReadErrorMessage(res) {
    if (!res || typeof res.text !== "function") {
      return "";
    }
    try {
      const raw = await res.text();
      if (!raw) {
        return "";
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.message === "string") {
          return parsed.message;
        }
      } catch {
        // non-JSON response body
      }
      return raw;
    } catch {
      return "";
    }
  }

  async function requestJson(url, { fetchImpl, headers, allowNotFound = false }) {
    if (typeof fetchImpl !== "function") {
      throw new GitHubApiError({
        code: "NETWORK",
        status: null,
        message: "Trình duyệt hoặc môi trường hiện tại không hỗ trợ fetch.",
      });
    }

    let res;
    try {
      res = await fetchImpl(url, { headers });
    } catch {
      throw new GitHubApiError({
        code: "NETWORK",
        status: null,
        message:
          "Không thể kết nối tới GitHub API. Kiểm tra kết nối mạng hoặc thử lại sau.",
      });
    }

    const rateLimit = extractRateLimit(res.headers);

    if (res.status === 404 && allowNotFound) {
      return {
        notFound: true,
        data: null,
        headers: res.headers,
        rateLimit,
      };
    }

    if (!res.ok) {
      const bodyMessage = await safeReadErrorMessage(res);
      const retryAfter = getHeader(res.headers, "retry-after");

      if (res.status === 404) {
        throw new GitHubApiError({
          code: "NOT_FOUND",
          status: 404,
          resetAt: rateLimit.resetAt,
          remaining: rateLimit.remaining,
          message: "Không tìm thấy tài khoản hoặc repository trên GitHub.",
        });
      }

      if (res.status === 401) {
        throw new GitHubApiError({
          code: "UNAUTHORIZED",
          status: 401,
          resetAt: rateLimit.resetAt,
          remaining: rateLimit.remaining,
          message:
            "GitHub Personal Access Token (PAT) không hợp lệ hoặc đã hết hạn.",
        });
      }

      const isRateLimit =
        res.status === 429 ||
        (res.status === 403 &&
          (rateLimit.remaining === 0 ||
            retryAfter !== null ||
            /rate limit/i.test(bodyMessage)));

      if (isRateLimit) {
        const resetNote = rateLimit.resetIso
          ? ` Giới hạn sẽ đặt lại lúc ${rateLimit.resetIso}.`
          : "";
        throw new GitHubApiError({
          code: "RATE_LIMIT",
          status: res.status,
          resetAt: rateLimit.resetAt,
          remaining: rateLimit.remaining ?? 0,
          message: `Đã vượt giới hạn gọi GitHub API.${resetNote} Bạn có thể nhập GitHub PAT (chỉ lưu trong phiên hiện tại) để tăng giới hạn.`,
        });
      }

      const cleanedDetail = cleanErrorText(bodyMessage);
      throw new GitHubApiError({
        code: "HTTP_ERROR",
        status: res.status,
        resetAt: rateLimit.resetAt,
        remaining: rateLimit.remaining,
        message: cleanedDetail
          ? `GitHub API trả về lỗi HTTP ${res.status}: ${cleanedDetail}`
          : `GitHub API trả về lỗi HTTP ${res.status}.`,
      });
    }

    let data;
    try {
      data = await res.json();
    } catch {
      throw new GitHubApiError({
        code: "HTTP_ERROR",
        status: res.status,
        resetAt: rateLimit.resetAt,
        remaining: rateLimit.remaining,
        message: "Phản hồi từ GitHub API không phải JSON hợp lệ.",
      });
    }

    return {
      notFound: false,
      data,
      headers: res.headers,
      rateLimit,
    };
  }

  async function fetchProfileAndRepos(input, options) {
    const parsed = Sanitize.parseGithubInput(input);
    if (!parsed.ok) {
      throw new GitHubApiError({
        code: "INVALID_INPUT",
        status: null,
        message: parsed.error,
      });
    }

    const opts = options && typeof options === "object" ? options : {};
    const username = parsed.username;
    const token =
      typeof opts.token === "string" ? opts.token.trim() : "";
    const forceRefresh = Boolean(opts.forceRefresh);
    let maxPages = DEFAULT_MAX_PAGES;
    if (
      opts.maxPages !== undefined &&
      opts.maxPages !== null &&
      opts.maxPages !== ""
    ) {
      const maxPagesRaw = Number(opts.maxPages);
      if (Number.isFinite(maxPagesRaw)) {
        maxPages = Math.max(1, Math.trunc(maxPagesRaw));
      }
    }
    const fetchImpl = resolveFetchImpl(opts);

    const cacheKey = `${username.toLowerCase()}:${getTokenCacheKeyPart(token)}`;
    if (!forceRefresh && profileCache.has(cacheKey)) {
      const cached = profileCache.get(cacheKey);
      return {
        profile: deepClone(cached.profile),
        repos: deepClone(cached.repos),
        rateLimit: deepClone(cached.rateLimit),
        fromCache: true,
        truncated: cached.truncated,
      };
    }

    const headers = buildHeaders(token);
    const profileResp = await requestJson(
      `${API_BASE}/users/${encodeURIComponent(username)}`,
      { fetchImpl, headers }
    );

    const profile = profileResp.data || {};
    let latestRateLimit = profileResp.rateLimit;

    let useAuthReposEndpoint = false;
    if (
      token &&
      String(profile.type || "").toLowerCase() !== "organization"
    ) {
      try {
        const authRes = await fetchImpl(`${API_BASE}/user`, { headers });
        if (authRes) {
          latestRateLimit = extractRateLimit(authRes.headers);
          if (authRes.status === 401) {
            throw new GitHubApiError({
              code: "UNAUTHORIZED",
              status: 401,
              resetAt: latestRateLimit.resetAt,
              remaining: latestRateLimit.remaining,
              message:
                "GitHub Personal Access Token (PAT) không hợp lệ hoặc đã hết hạn.",
            });
          }
          if (authRes.ok) {
            const authUser = await authRes.json().catch(() => null);
            if (
              authUser &&
              typeof authUser.login === "string" &&
              authUser.login.toLowerCase() === username.toLowerCase()
            ) {
              useAuthReposEndpoint = true;
            }
          }
        }
      } catch (err) {
        if (err instanceof GitHubApiError && err.code === "UNAUTHORIZED") {
          throw err;
        }
        useAuthReposEndpoint = false;
      }
    }

    const repos = [];
    let nextUrl = useAuthReposEndpoint
      ? `${API_BASE}/user/repos?per_page=100&sort=updated&affiliation=owner`
      : `${API_BASE}/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated&type=owner`;
    let pagesFetched = 0;
    let truncated = false;

    while (nextUrl && pagesFetched < maxPages) {
      const pageResp = await requestJson(nextUrl, { fetchImpl, headers });
      latestRateLimit = pageResp.rateLimit;
      const items = Array.isArray(pageResp.data) ? pageResp.data : [];

      for (const repo of items) {
        if (!repo || repo.private) {
          continue;
        }
        if (useAuthReposEndpoint) {
          const ownerLogin =
            repo.owner && typeof repo.owner.login === "string"
              ? repo.owner.login.toLowerCase()
              : "";
          if (ownerLogin !== username.toLowerCase()) {
            continue;
          }
        }
        repos.push(repo);
      }

      pagesFetched += 1;
      const links = parseLinkHeader(getHeader(pageResp.headers, "link"));
      if (links.next) {
        if (pagesFetched >= maxPages) {
          truncated = true;
          nextUrl = null;
        } else {
          nextUrl = links.next;
        }
      } else {
        nextUrl = null;
      }
    }

    profileCache.set(cacheKey, {
      profile: deepClone(profile),
      repos: deepClone(repos),
      rateLimit: deepClone(latestRateLimit),
      truncated,
    });

    return {
      profile: deepClone(profile),
      repos: deepClone(repos),
      rateLimit: deepClone(latestRateLimit),
      fromCache: false,
      truncated,
    };
  }

  async function fetchRepoEnrichment(owner, repoName, options) {
    const cleanOwner = typeof owner === "string" ? owner.trim() : "";
    const cleanRepo = typeof repoName === "string" ? repoName.trim() : "";
    if (!cleanOwner || !cleanRepo) {
      throw new GitHubApiError({
        code: "INVALID_INPUT",
        status: null,
        message: "Thiếu tên chủ sở hữu hoặc tên repository.",
      });
    }

    const opts = options && typeof options === "object" ? options : {};
    const token =
      typeof opts.token === "string" ? opts.token.trim() : "";
    const forceRefresh = Boolean(opts.forceRefresh);
    const fetchImpl = resolveFetchImpl(opts);

    const cacheKey = `${cleanOwner.toLowerCase()}/${cleanRepo.toLowerCase()}:${getTokenCacheKeyPart(
      token
    )}`;
    if (!forceRefresh && enrichmentCache.has(cacheKey)) {
      const cached = enrichmentCache.get(cacheKey);
      return {
        readmeText: cached.readmeText,
        languages: deepClone(cached.languages),
        rateLimit: deepClone(cached.rateLimit),
      };
    }

    const headers = buildHeaders(token);
    const repoPath = `${API_BASE}/repos/${encodeURIComponent(
      cleanOwner
    )}/${encodeURIComponent(cleanRepo)}`;

    const [readmeSettled, langSettled] = await Promise.allSettled([
      requestJson(`${repoPath}/readme`, {
        fetchImpl,
        headers,
        allowNotFound: true,
      }),
      requestJson(`${repoPath}/languages`, {
        fetchImpl,
        headers,
        allowNotFound: true,
      }),
    ]);

    const readmeErr =
      readmeSettled.status === "rejected" ? readmeSettled.reason : null;
    const langErr =
      langSettled.status === "rejected" ? langSettled.reason : null;

    if (readmeErr || langErr) {
      const priorityErr = [readmeErr, langErr].find(
        (err) =>
          err && (err.code === "UNAUTHORIZED" || err.code === "RATE_LIMIT")
      );
      if (priorityErr) {
        throw priorityErr;
      }
      if (readmeErr && langErr) {
        throw readmeErr;
      }
    }

    const readmeResp =
      readmeSettled.status === "fulfilled" ? readmeSettled.value : null;
    const langResp =
      langSettled.status === "fulfilled" ? langSettled.value : null;

    let readmeText = null;
    if (readmeResp && !readmeResp.notFound && readmeResp.data) {
      const data = readmeResp.data;
      if (data.encoding === "base64" && typeof data.content === "string") {
        readmeText = Sanitize.decodeBase64Utf8(data.content);
      } else if (typeof data.content === "string") {
        readmeText = data.content;
      }
    }

    const languages =
      langResp &&
      !langResp.notFound &&
      langResp.data &&
      typeof langResp.data === "object" &&
      !Array.isArray(langResp.data)
        ? langResp.data
        : {};

    const errWithRate = [langErr, readmeErr].find(
      (err) => err && (err.remaining != null || err.resetAt != null)
    );
    const errRateLimit = errWithRate
      ? {
          limit: null,
          remaining:
            errWithRate.remaining != null ? errWithRate.remaining : null,
          resetAt: errWithRate.resetAt != null ? errWithRate.resetAt : null,
          resetIso:
            errWithRate.resetAt != null
              ? new Date(errWithRate.resetAt).toISOString()
              : null,
        }
      : null;

    const rateLimit =
      langResp && hasRateLimitData(langResp.rateLimit)
        ? langResp.rateLimit
        : readmeResp && hasRateLimitData(readmeResp.rateLimit)
        ? readmeResp.rateLimit
        : errRateLimit ||
          (langResp && langResp.rateLimit) ||
          (readmeResp && readmeResp.rateLimit) ||
          extractRateLimit(null);

    const isPartial = Boolean(readmeErr || langErr);
    if (!isPartial) {
      enrichmentCache.set(cacheKey, {
        readmeText,
        languages: deepClone(languages),
        rateLimit: deepClone(rateLimit),
      });
    }

    const result = {
      readmeText,
      languages: deepClone(languages),
      rateLimit: deepClone(rateLimit),
    };
    if (isPartial) {
      result.partial = true;
    }
    return result;
  }

  function clearCache() {
    profileCache.clear();
    enrichmentCache.clear();
  }

  return {
    GitHubApiError,
    parseLinkHeader,
    extractRateLimit,
    fetchProfileAndRepos,
    fetchRepoEnrichment,
    clearCache,
  };
});
