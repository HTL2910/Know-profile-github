"use strict";

const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const GitHubApi = require("../../src/github-api.js");
const normalUser = require("../fixtures/normal-user.json");
const readmeSamples = require("../fixtures/readme-samples.json");

function makeJsonResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    async json() {
      return body;
    },
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    },
  };
}

describe("KnowProfile.GitHubApi", () => {
  beforeEach(() => {
    GitHubApi.clearCache();
  });

  it("exposes UMD-lite globalThis.KnowProfile.GitHubApi without requiring manual sanitize preload", () => {
    assert.ok(globalThis.KnowProfile);
    assert.strictEqual(globalThis.KnowProfile.GitHubApi, GitHubApi);
  });

  describe("parseLinkHeader", () => {
    it("parses multi-rel Link headers including commas inside query URLs and unquoted rels", () => {
      const header =
        '<https://api.github.com/users/octocat/repos?per_page=100&q=a,b&page=2>; rel="next", ' +
        '<https://api.github.com/users/octocat/repos?per_page=100&page=5>; rel=last';
      const links = GitHubApi.parseLinkHeader(header);
      assert.strictEqual(
        links.next,
        "https://api.github.com/users/octocat/repos?per_page=100&q=a,b&page=2"
      );
      assert.strictEqual(
        links.last,
        "https://api.github.com/users/octocat/repos?per_page=100&page=5"
      );
      assert.deepEqual(GitHubApi.parseLinkHeader(null), {});
      assert.deepEqual(GitHubApi.parseLinkHeader(""), {});
    });
  });

  describe("extractRateLimit", () => {
    it("supports Web Headers, Map, and plain objects and preserves remaining === 0 with ms resetAt", () => {
      const resetSec = 1795842000;
      const expectedMs = resetSec * 1000;
      const expectedIso = new Date(expectedMs).toISOString();

      const fromWebHeaders = GitHubApi.extractRateLimit(
        new Headers({
          "X-RateLimit-Limit": "60",
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(resetSec),
        })
      );
      assert.deepEqual(fromWebHeaders, {
        limit: 60,
        remaining: 0,
        resetAt: expectedMs,
        resetIso: expectedIso,
      });

      const fromMap = GitHubApi.extractRateLimit(
        new Map([
          ["X-RateLimit-Limit", "5000"],
          ["x-ratelimit-remaining", "4999"],
          ["X-RateLimit-Reset", String(resetSec)],
        ])
      );
      assert.strictEqual(fromMap.limit, 5000);
      assert.strictEqual(fromMap.remaining, 4999);
      assert.strictEqual(fromMap.resetAt, expectedMs);

      const fromObj = GitHubApi.extractRateLimit({
        "X-RateLimit-Limit": "60",
        "X-RateLimit-Remaining": "42",
        "X-RateLimit-Reset": String(resetSec),
      });
      assert.strictEqual(fromObj.limit, 60);
      assert.strictEqual(fromObj.remaining, 42);

      assert.deepEqual(GitHubApi.extractRateLimit(null), {
        limit: null,
        remaining: null,
        resetAt: null,
        resetIso: null,
      });
    });
  });

  describe("fetchProfileAndRepos", () => {
    it("rejects invalid input with INVALID_INPUT without calling fetch", async () => {
      let called = 0;
      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("https://gitlab.com/octocat", {
            fetchImpl: async () => {
              called += 1;
              return makeJsonResponse({});
            },
          }),
        (err) => {
          assert.ok(err instanceof GitHubApi.GitHubApiError);
          assert.strictEqual(err.code, "INVALID_INPUT");
          return true;
        }
      );
      assert.strictEqual(called, 0);
    });

    it("fetches profile and single-page repos from URL input", async () => {
      const calls = [];
      const res = await GitHubApi.fetchProfileAndRepos(
        "https://github.com/HTL2910?tab=repositories",
        {
          fetchImpl: async (url) => {
            calls.push(url);
            if (url === "https://api.github.com/users/HTL2910") {
              return makeJsonResponse(normalUser.profile, {
                headers: {
                  "x-ratelimit-limit": "60",
                  "x-ratelimit-remaining": "59",
                  "x-ratelimit-reset": "1795842000",
                },
              });
            }
            if (url.startsWith("https://api.github.com/users/HTL2910/repos")) {
              return makeJsonResponse(normalUser.repos, {
                headers: {
                  "x-ratelimit-limit": "60",
                  "x-ratelimit-remaining": "58",
                  "x-ratelimit-reset": "1795842000",
                },
              });
            }
            throw new Error(`Unexpected URL: ${url}`);
          },
        }
      );

      assert.strictEqual(res.profile.login, "HTL2910");
      assert.strictEqual(res.repos.length, normalUser.repos.length);
      assert.strictEqual(res.fromCache, false);
      assert.strictEqual(res.truncated, false);
      assert.strictEqual(res.rateLimit.remaining, 58);
      assert.strictEqual(calls.length, 2);
    });

    it("follows Link rel=next pagination across multiple pages and enforces maxPages truncation", async () => {
      const page1Url =
        "https://api.github.com/users/HTL2910/repos?per_page=100&sort=updated&type=owner";
      const page2Url =
        "https://api.github.com/users/HTL2910/repos?per_page=100&page=2";
      const page3Url =
        "https://api.github.com/users/HTL2910/repos?per_page=100&page=3";

      const mockFetch = async (url) => {
        if (url === "https://api.github.com/users/HTL2910") {
          return makeJsonResponse(normalUser.profile);
        }
        if (url === page1Url) {
          return makeJsonResponse([{ id: 1, name: "r1", private: false }], {
            headers: { Link: `<${page2Url}>; rel="next"` },
          });
        }
        if (url === page2Url) {
          return makeJsonResponse([{ id: 2, name: "r2", private: false }], {
            headers: { Link: `<${page3Url}>; rel="next"` },
          });
        }
        if (url === page3Url) {
          return makeJsonResponse([{ id: 3, name: "r3", private: false }]);
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      const fullRes = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        fetchImpl: mockFetch,
      });
      assert.strictEqual(fullRes.repos.length, 3);
      assert.strictEqual(fullRes.truncated, false);

      GitHubApi.clearCache();
      const cappedRes = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        fetchImpl: mockFetch,
        maxPages: 2,
      });
      assert.strictEqual(cappedRes.repos.length, 2);
      assert.strictEqual(cappedRes.truncated, true);
    });

    it("uses /user self-check with PAT, calls /user/repos?affiliation=owner, filters owner & !private", async () => {
      const seenAuthHeaders = [];
      const seenUrls = [];
      const res = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        token: "ghp_test_token",
        fetchImpl: async (url, init) => {
          seenUrls.push(url);
          seenAuthHeaders.push(init.headers.Authorization);
          if (url === "https://api.github.com/users/HTL2910") {
            return makeJsonResponse(normalUser.profile);
          }
          if (url === "https://api.github.com/user") {
            return makeJsonResponse({ login: "HTL2910" });
          }
          if (
            url ===
            "https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner"
          ) {
            return makeJsonResponse([
              {
                id: 1,
                name: "public-own",
                private: false,
                owner: { login: "HTL2910" },
              },
              {
                id: 2,
                name: "secret-repo",
                private: true,
                owner: { login: "HTL2910" },
              },
              {
                id: 3,
                name: "other-org-repo",
                private: false,
                owner: { login: "some-org" },
              },
            ]);
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.ok(seenAuthHeaders.every((h) => h === "Bearer ghp_test_token"));
      assert.ok(
        seenUrls.includes(
          "https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner"
        )
      );
      assert.deepEqual(
        res.repos.map((r) => r.name),
        ["public-own"]
      );
    });

    it("falls back to /users/{username}/repos when /user returns a different login", async () => {
      const seenUrls = [];
      await GitHubApi.fetchProfileAndRepos("HTL2910", {
        token: "ghp_other_user",
        fetchImpl: async (url) => {
          seenUrls.push(url);
          if (url === "https://api.github.com/users/HTL2910") {
            return makeJsonResponse(normalUser.profile);
          }
          if (url === "https://api.github.com/user") {
            return makeJsonResponse({ login: "another-user" });
          }
          if (
            url ===
            "https://api.github.com/users/HTL2910/repos?per_page=100&sort=updated&type=owner"
          ) {
            return makeJsonResponse(normalUser.repos);
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.ok(
        seenUrls.includes(
          "https://api.github.com/users/HTL2910/repos?per_page=100&sort=updated&type=owner"
        )
      );
    });

    it("caches results by username + auth mode, protects cached array, and supports forceRefresh", async () => {
      let fetches = 0;
      const mockFetch = async (url) => {
        fetches += 1;
        if (url === "https://api.github.com/users/HTL2910") {
          return makeJsonResponse(normalUser.profile);
        }
        return makeJsonResponse(normalUser.repos.slice(0, 2));
      };

      const first = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        fetchImpl: mockFetch,
      });
      assert.strictEqual(first.fromCache, false);
      assert.strictEqual(fetches, 2);

      first.repos.push({ id: 999, name: "mutated" });

      const second = await GitHubApi.fetchProfileAndRepos("htl2910", {
        fetchImpl: mockFetch,
      });
      assert.strictEqual(second.fromCache, true);
      assert.strictEqual(second.repos.length, 2);
      assert.strictEqual(fetches, 2);

      const refreshed = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        fetchImpl: mockFetch,
        forceRefresh: true,
      });
      assert.strictEqual(refreshed.fromCache, false);
      assert.strictEqual(fetches, 4);
    });

    it("isolates cache entries by distinct PAT tokens and deep-clones cached profile/repos", async () => {
      const tokenAFetch = async (url) => {
        if (url === "https://api.github.com/users/alice") {
          return makeJsonResponse({ login: "alice", name: "Alice" });
        }
        if (url === "https://api.github.com/user") {
          return makeJsonResponse({ login: "alice" });
        }
        return makeJsonResponse([
          { id: 1, name: "secret-free-repo", private: false, owner: { login: "alice" } },
        ]);
      };

      const resA = await GitHubApi.fetchProfileAndRepos("alice", {
        token: "ghp_VALID_TOKEN_A",
        fetchImpl: tokenAFetch,
      });
      assert.strictEqual(resA.fromCache, false);

      // Mutating returned nested objects must not poison the cache
      resA.profile.name = "MUTATED_PROFILE";
      resA.repos[0].name = "MUTATED_BY_CALLER";

      const resAAgain = await GitHubApi.fetchProfileAndRepos("alice", {
        token: "ghp_VALID_TOKEN_A",
        fetchImpl: async () => {
          throw new Error("Should have used cache for identical tokenA");
        },
      });
      assert.strictEqual(resAAgain.fromCache, true);
      assert.strictEqual(resAAgain.profile.name, "Alice");
      assert.strictEqual(resAAgain.repos[0].name, "secret-free-repo");

      // Different tokenB must NOT reuse tokenA's cache slot
      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("alice", {
            token: "ghp_INVALID_TOKEN_B",
            fetchImpl: async () =>
              makeJsonResponse({ message: "Bad credentials" }, { status: 401 }),
          }),
        (err) => err.code === "UNAUTHORIZED" && err.status === 401
      );
    });

    it("guards null options, clamps maxPages <= 0 to 1, and binds globalThis.fetch safely", async () => {
      const page1Url =
        "https://api.github.com/users/octocat/repos?per_page=100&sort=updated&type=owner";
      const page2Url =
        "https://api.github.com/users/octocat/repos?per_page=100&page=2";

      const cappedZero = await GitHubApi.fetchProfileAndRepos("octocat", {
        maxPages: 0,
        fetchImpl: async (url) => {
          if (url === "https://api.github.com/users/octocat") {
            return makeJsonResponse({ login: "octocat" });
          }
          if (url === page1Url) {
            return makeJsonResponse([{ id: 1, name: "p1", private: false }], {
              headers: { Link: `<${page2Url}>; rel="next"` },
            });
          }
          throw new Error(`Should not fetch beyond 1 page: ${url}`);
        },
      });
      assert.strictEqual(cappedZero.repos.length, 1);
      assert.strictEqual(cappedZero.truncated, true);

      GitHubApi.clearCache();
      const prevFetch = globalThis.fetch;
      globalThis.fetch = async function (url) {
        assert.strictEqual(this, globalThis);
        if (url === "https://api.github.com/users/octocat") {
          return makeJsonResponse({ login: "octocat" });
        }
        return makeJsonResponse([]);
      };
      try {
        const nullOptsRes = await GitHubApi.fetchProfileAndRepos("octocat", null);
        assert.strictEqual(nullOptsRes.profile.login, "octocat");
        assert.deepEqual(nullOptsRes.repos, []);
      } finally {
        globalThis.fetch = prevFetch;
      }
    });

    it("maps 404, 401, 403 rate limit, 403 non-rate-limit, 429, and network errors accurately", async () => {
      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("missing-user", {
            fetchImpl: async () => makeJsonResponse({ message: "Not Found" }, { status: 404 }),
          }),
        (err) => err.code === "NOT_FOUND" && err.status === 404
      );

      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("HTL2910", {
            token: "bad-token",
            fetchImpl: async () =>
              makeJsonResponse({ message: "Bad credentials" }, { status: 401 }),
          }),
        (err) => err.code === "UNAUTHORIZED" && err.status === 401
      );

      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("HTL2910", {
            fetchImpl: async () =>
              makeJsonResponse(
                { message: "API rate limit exceeded" },
                {
                  status: 403,
                  headers: {
                    "x-ratelimit-limit": "60",
                    "x-ratelimit-remaining": "0",
                    "x-ratelimit-reset": "1795842000",
                  },
                }
              ),
          }),
        (err) =>
          err.code === "RATE_LIMIT" &&
          err.remaining === 0 &&
          err.resetAt === 1795842000 * 1000
      );

      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("HTL2910", {
            fetchImpl: async () =>
              makeJsonResponse(
                { message: "Forbidden by resource policy" },
                {
                  status: 403,
                  headers: { "x-ratelimit-remaining": "55" },
                }
              ),
          }),
        (err) => err.code === "HTTP_ERROR" && err.status === 403
      );

      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("HTL2910", {
            fetchImpl: async () =>
              makeJsonResponse(
                { message: "Too many requests" },
                { status: 429, headers: { "retry-after": "60" } }
              ),
          }),
        (err) => err.code === "RATE_LIMIT" && err.status === 429
      );

      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("HTL2910", {
            fetchImpl: async () => {
              throw new TypeError("Failed to fetch");
            },
          }),
        (err) => err.code === "NETWORK"
      );
    });
  });

  describe("fetchRepoEnrichment", () => {
    it("decodes UTF-8 base64 README and fetches languages concurrently", async () => {
      const res = await GitHubApi.fetchRepoEnrichment("HTL2910", "AWS-AI-chatbot", {
        fetchImpl: async (url) => {
          if (url.endsWith("/readme")) {
            return makeJsonResponse({
              encoding: "base64",
              content: readmeSamples.vietnameseWithEmoji.base64Chunked,
            });
          }
          if (url.endsWith("/languages")) {
            return makeJsonResponse(readmeSamples.languagesSample);
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.strictEqual(
        res.readmeText,
        readmeSamples.vietnameseWithEmoji.rawText
      );
      assert.deepEqual(res.languages, readmeSamples.languagesSample);
    });

    it("returns readmeText: null gracefully when /readme returns 404", async () => {
      const res = await GitHubApi.fetchRepoEnrichment("HTL2910", "Wocel", {
        fetchImpl: async (url) => {
          if (url.endsWith("/readme")) {
            return makeJsonResponse({ message: "Not Found" }, { status: 404 });
          }
          if (url.endsWith("/languages")) {
            return makeJsonResponse({ "C#": 12000 });
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.strictEqual(res.readmeText, null);
      assert.deepEqual(res.languages, { "C#": 12000 });
    });

    it("throws GitHubApiError on rate limit or unauthorized enrichment calls", async () => {
      await assert.rejects(
        () =>
          GitHubApi.fetchRepoEnrichment("HTL2910", "Wocel", {
            fetchImpl: async () =>
              makeJsonResponse(
                { message: "API rate limit exceeded" },
                { status: 403, headers: { "x-ratelimit-remaining": "0" } }
              ),
          }),
        (err) => err.code === "RATE_LIMIT"
      );
    });

    it("isolates enrichment cache by token, deep-clones languages, selects non-null rateLimit, and guards null options", async () => {
      const res = await GitHubApi.fetchRepoEnrichment("HTL2910", "Wocel", {
        token: "ghp_ENRICH_A",
        fetchImpl: async (url) => {
          if (url.endsWith("/readme")) {
            return makeJsonResponse(
              { message: "Not Found" },
              {
                status: 404,
                headers: {
                  "x-ratelimit-limit": "5000",
                  "x-ratelimit-remaining": "4990",
                  "x-ratelimit-reset": "1795842000",
                },
              }
            );
          }
          if (url.endsWith("/languages")) {
            return makeJsonResponse({ "C#": 12000 });
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.strictEqual(res.rateLimit.remaining, 4990);
      assert.strictEqual(res.rateLimit.limit, 5000);
      res.languages["C#"] = 999999;

      const cachedA = await GitHubApi.fetchRepoEnrichment("HTL2910", "Wocel", {
        token: "ghp_ENRICH_A",
        fetchImpl: async () => {
          throw new Error("Should hit enrichment cache for tokenA");
        },
      });
      assert.strictEqual(cachedA.languages["C#"], 12000);

      await assert.rejects(
        () =>
          GitHubApi.fetchRepoEnrichment("HTL2910", "Wocel", {
            token: "ghp_ENRICH_B",
            fetchImpl: async () =>
              makeJsonResponse({ message: "Bad credentials" }, { status: 401 }),
          }),
        (err) => err.code === "UNAUTHORIZED"
      );

      const prevFetch = globalThis.fetch;
      globalThis.fetch = async function (url) {
        assert.strictEqual(this, globalThis);
        if (url.endsWith("/readme")) {
          return makeJsonResponse({ message: "Not Found" }, { status: 404 });
        }
        return makeJsonResponse({ TypeScript: 4096 });
      };
      try {
        const nullOptRes = await GitHubApi.fetchRepoEnrichment(
          "HTL2910",
          "null-opts-repo",
          null
        );
        assert.deepEqual(nullOptRes.languages, { TypeScript: 4096 });
      } finally {
        globalThis.fetch = prevFetch;
      }
    });

    it("preserves valid /readme 200 when /languages fails 500 and does NOT cache partial failure", async () => {
      let langCalls = 0;
      let readmeCalls = 0;
      const first = await GitHubApi.fetchRepoEnrichment("HTL2910", "partial-lang-500", {
        fetchImpl: async (url) => {
          if (url.endsWith("/readme")) {
            readmeCalls += 1;
            return makeJsonResponse(
              {
                encoding: "base64",
                content: Buffer.from("# Partial OK\nPyTorch RAG", "utf8").toString("base64"),
              },
              {
                headers: {
                  "x-ratelimit-limit": "60",
                  "x-ratelimit-remaining": "54",
                  "x-ratelimit-reset": "1795842000",
                },
              }
            );
          }
          if (url.endsWith("/languages")) {
            langCalls += 1;
            return makeJsonResponse(
              { message: "Languages service down" },
              { status: 500 }
            );
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.strictEqual(first.readmeText, "# Partial OK\nPyTorch RAG");
      assert.deepEqual(first.languages, {});
      assert.strictEqual(first.rateLimit.remaining, 54);
      assert.strictEqual(first.partial, true);
      assert.strictEqual(readmeCalls, 1);
      assert.strictEqual(langCalls, 1);

      // Subsequent call must retry instead of serving stale partial cache
      const retry = await GitHubApi.fetchRepoEnrichment("HTL2910", "partial-lang-500", {
        fetchImpl: async (url) => {
          if (url.endsWith("/readme")) {
            readmeCalls += 1;
            return makeJsonResponse({
              encoding: "base64",
              content: Buffer.from("# Recovered", "utf8").toString("base64"),
            });
          }
          if (url.endsWith("/languages")) {
            langCalls += 1;
            return makeJsonResponse({ Python: 5000 });
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });
      assert.strictEqual(readmeCalls, 2);
      assert.strictEqual(langCalls, 2);
      assert.strictEqual(retry.readmeText, "# Recovered");
      assert.deepEqual(retry.languages, { Python: 5000 });
      assert.strictEqual(retry.partial, undefined);
    });

    it("preserves valid /languages 200 when /readme fails 500 and throws when auth/rate-limit or both fail", async () => {
      const partialReadme500 = await GitHubApi.fetchRepoEnrichment(
        "HTL2910",
        "partial-readme-500",
        {
          fetchImpl: async (url) => {
            if (url.endsWith("/readme")) {
              return makeJsonResponse({ message: "Readme error" }, { status: 500 });
            }
            if (url.endsWith("/languages")) {
              return makeJsonResponse(
                { Rust: 9000 },
                {
                  headers: {
                    "x-ratelimit-limit": "60",
                    "x-ratelimit-remaining": "53",
                    "x-ratelimit-reset": "1795842000",
                  },
                }
              );
            }
            throw new Error(`Unexpected URL: ${url}`);
          },
        }
      );
      assert.strictEqual(partialReadme500.readmeText, null);
      assert.deepEqual(partialReadme500.languages, { Rust: 9000 });
      assert.strictEqual(partialReadme500.rateLimit.remaining, 53);
      assert.strictEqual(partialReadme500.partial, true);

      // 401 on one branch must still throw UNAUTHORIZED
      await assert.rejects(
        () =>
          GitHubApi.fetchRepoEnrichment("HTL2910", "partial-401", {
            fetchImpl: async (url) => {
              if (url.endsWith("/readme")) {
                return makeJsonResponse({ message: "Bad credentials" }, { status: 401 });
              }
              return makeJsonResponse({ TypeScript: 1200 });
            },
          }),
        (err) => err.code === "UNAUTHORIZED" && err.status === 401
      );

      // Both failing must throw
      await assert.rejects(
        () =>
          GitHubApi.fetchRepoEnrichment("HTL2910", "both-500", {
            fetchImpl: async () =>
              makeJsonResponse({ message: "Down" }, { status: 500 }),
          }),
        (err) => err.code === "HTTP_ERROR" && err.status === 500
      );
    });
  });

  describe("Tier 5 adversarial fetchProfileAndRepos edge cases", () => {
    it("rejects mid-pagination 500/403/network errors cleanly without poisoning profileCache", async () => {
      const page1Url =
        "https://api.github.com/users/paged-err/repos?per_page=100&sort=updated&type=owner";
      const page2Url =
        "https://api.github.com/users/paged-err/repos?per_page=100&page=2";

      let failPage2 = true;
      const mockFetch = async (url) => {
        if (url === "https://api.github.com/users/paged-err") {
          return makeJsonResponse({ login: "paged-err" });
        }
        if (url === page1Url) {
          return makeJsonResponse([{ id: 1, name: "r1", private: false }], {
            headers: { Link: `<${page2Url}>; rel="next"` },
          });
        }
        if (url === page2Url) {
          if (failPage2) {
            return makeJsonResponse({ message: "Internal Server Error" }, { status: 500 });
          }
          return makeJsonResponse([{ id: 2, name: "r2", private: false }]);
        }
        throw new Error(`Unexpected URL: ${url}`);
      };

      await assert.rejects(
        () => GitHubApi.fetchProfileAndRepos("paged-err", { fetchImpl: mockFetch }),
        (err) => err.code === "HTTP_ERROR" && err.status === 500
      );

      // Subsequent fetch must NOT hit cache (profileCache was not poisoned by page-2 failure)
      failPage2 = false;
      const recovered = await GitHubApi.fetchProfileAndRepos("paged-err", {
        fetchImpl: mockFetch,
      });
      assert.strictEqual(recovered.fromCache, false);
      assert.deepEqual(
        recovered.repos.map((r) => r.name),
        ["r1", "r2"]
      );
    });

    it("maps 403 with Retry-After header (without X-RateLimit-Remaining: 0) to RATE_LIMIT", async () => {
      await assert.rejects(
        () =>
          GitHubApi.fetchProfileAndRepos("retry-after-user", {
            fetchImpl: async () =>
              makeJsonResponse(
                { message: "Secondary abuse detection triggered" },
                {
                  status: 403,
                  headers: {
                    "Retry-After": "120",
                    "X-RateLimit-Remaining": "42",
                  },
                }
              ),
          }),
        (err) => err.code === "RATE_LIMIT" && err.status === 403
      );
    });

    it("falls back cleanly to /users/{username}/repos when PAT /user returns 403", async () => {
      const seenUrls = [];
      const res = await GitHubApi.fetchProfileAndRepos("HTL2910", {
        token: "ghp_fine_grained_limited",
        fetchImpl: async (url) => {
          seenUrls.push(url);
          if (url === "https://api.github.com/users/HTL2910") {
            return makeJsonResponse(normalUser.profile);
          }
          if (url === "https://api.github.com/user") {
            return makeJsonResponse({ message: "Resource not accessible by personal access token" }, { status: 403 });
          }
          if (
            url ===
            "https://api.github.com/users/HTL2910/repos?per_page=100&sort=updated&type=owner"
          ) {
            return makeJsonResponse(normalUser.repos.slice(0, 2));
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      });

      assert.strictEqual(res.repos.length, 2);
      assert.ok(
        seenUrls.includes(
          "https://api.github.com/users/HTL2910/repos?per_page=100&sort=updated&type=owner"
        )
      );
    });
  });
});
