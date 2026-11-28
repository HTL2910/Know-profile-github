"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const Analyzer = require("../../src/analyzer.js");
const normalUser = require("../fixtures/normal-user.json");
const zeroReposUser = require("../fixtures/zero-repos-user.json");
const sparseMetadata = require("../fixtures/sparse-metadata.json");
const forkHeavyUser = require("../fixtures/fork-heavy-user.json");
const orgAccount = require("../fixtures/organization-account.json");
const readmeSamples = require("../fixtures/readme-samples.json");

const FIXED_NOW = Date.parse("2026-11-28T00:00:00Z");

describe("KnowProfile.Analyzer — capabilities, profile synthesis & need discovery", () => {
  describe("analyzeRepoCapabilities", () => {
    it("computes deterministic activityLevel using options.now and preserves normalized fields", () => {
      const active = Analyzer.analyzeRepoCapabilities(
        normalUser.repos[3],
        readmeSamples.fastapiDockerReadme,
        { now: FIXED_NOW }
      );
      assert.strictEqual(active.activityLevel, "active");
      assert.strictEqual(active.isOriginal, true);
      assert.strictEqual(active.domain, "AI / ML & Data");
      assert.ok(active.capabilities.length >= 1);
      assert.ok(active.strengths.some((s) => s.id === "original"));
      assert.ok(active.strengths.some((s) => s.id === "maintained"));
      assert.ok(active.strengths.some((s) => s.id === "traction"));

      for (const key of ["learning", "use", "fork", "contribute"]) {
        assert.ok(
          Number.isInteger(active.needScores[key]) &&
            active.needScores[key] >= 0 &&
            active.needScores[key] <= 100
        );
        assert.ok(
          Array.isArray(active.needReasons[key]) &&
            active.needReasons[key].length >= 1
        );
      }

      const recent = Analyzer.analyzeRepoCapabilities(
        normalUser.repos[4],
        undefined,
        { now: FIXED_NOW }
      );
      assert.strictEqual(recent.activityLevel, "recent");

      const dormant = Analyzer.analyzeRepoCapabilities(
        normalUser.repos[7],
        undefined,
        { now: FIXED_NOW }
      );
      assert.strictEqual(dormant.activityLevel, "dormant");

      const archived = Analyzer.analyzeRepoCapabilities(
        normalUser.repos[9],
        undefined,
        { now: FIXED_NOW }
      );
      assert.strictEqual(archived.activityLevel, "archived");
      assert.strictEqual(archived.isOriginal, false);
      assert.ok(archived.strengths.some((s) => s.id === "archived"));
      assert.ok(archived.strengths.some((s) => s.id === "forked"));
      assert.ok(archived.needScores.contribute < active.needScores.contribute);
    });

    it("handles sparse metadata safely and emits sparse-metadata warning strength", () => {
      const analyzed = sparseMetadata.repos.map((r) =>
        Analyzer.analyzeRepoCapabilities(r, undefined, { now: FIXED_NOW })
      );
      for (const item of analyzed) {
        assert.ok(item.capabilities.length >= 1);
        assert.ok(
          item.strengths.some((s) => s.id === "sparse-metadata"),
          `Expected sparse-metadata warning on ${item.name}`
        );
      }
    });
  });

  describe("synthesizeUserProfile", () => {
    it("synthesizes a multi-domain normal profile, strips self-link bio, and selects original flagshipRepos", () => {
      const analyzed = normalUser.repos.map((r) =>
        Analyzer.analyzeRepoCapabilities(r, undefined, { now: FIXED_NOW })
      );
      const summary = Analyzer.synthesizeUserProfile(normalUser.profile, analyzed);

      assert.strictEqual(summary.username, "HTL2910");
      assert.strictEqual(summary.displayName, "Hà Thành Long");
      assert.strictEqual(summary.accountType, "User");
      assert.strictEqual(summary.bio, "");
      assert.strictEqual(summary.stats.totalRepos, 10);
      assert.strictEqual(summary.stats.originalRepos, 9);
      assert.strictEqual(summary.stats.forkRepos, 1);
      assert.strictEqual(summary.stats.archivedRepos, 1);
      assert.ok(summary.primaryDomains.length >= 3);
      for (const d of summary.primaryDomains) {
        assert.ok(d.share >= 0 && d.share <= 1 && !Number.isNaN(d.share));
      }
      assert.ok(summary.flagshipRepos.length >= 3);
      assert.ok(
        summary.flagshipRepos.every((r) => r.name !== "HTL2910"),
        "Self-profile README repo should not displace real flagship repos"
      );
      assert.ok(summary.strengths.length >= 1);
    });

    it("handles 0-repo users without NaN or division-by-zero", () => {
      const summary = Analyzer.synthesizeUserProfile(zeroReposUser.profile, []);
      assert.strictEqual(summary.stats.totalRepos, 0);
      assert.strictEqual(summary.stats.totalStars, 0);
      assert.deepEqual(summary.primaryDomains, []);
      assert.deepEqual(summary.topTechStack, []);
      assert.deepEqual(summary.topLanguages, []);
      assert.deepEqual(summary.flagshipRepos, []);
      assert.ok(summary.archetype.length > 0);
      assert.ok(summary.summary.length > 0 && !summary.summary.includes("NaN"));
    });

    it("weights original repos higher than forks on fork-heavy profiles", () => {
      const analyzed = forkHeavyUser.repos.map((r) =>
        Analyzer.analyzeRepoCapabilities(r, undefined, { now: FIXED_NOW })
      );
      const summary = Analyzer.synthesizeUserProfile(
        forkHeavyUser.profile,
        analyzed
      );
      assert.strictEqual(summary.primaryDomains[0].domain, "Web / Frontend");
      assert.ok(summary.summary.includes("fork"));
      assert.strictEqual(summary.flagshipRepos[0].name, "react-state-inspector");
    });

    it("adapts archetype and summary for Organization accounts", () => {
      const analyzed = orgAccount.repos.map((r) =>
        Analyzer.analyzeRepoCapabilities(r, undefined, { now: FIXED_NOW })
      );
      const summary = Analyzer.synthesizeUserProfile(orgAccount.profile, analyzed);
      assert.strictEqual(summary.accountType, "Organization");
      assert.ok(summary.archetype.includes("Tổ chức"));
      assert.ok(summary.summary.includes("Tổ chức"));
    });
  });

  describe("filterAndSortRepos", () => {
    it("filters by origin, domain, language, need, multi-term search and sorts without mutating input", () => {
      const analyzed = normalUser.repos.map((r) =>
        Analyzer.analyzeRepoCapabilities(r, undefined, { now: FIXED_NOW })
      );
      const snapshot = analyzed.map((r) => r.name);

      const originalOnly = Analyzer.filterAndSortRepos(analyzed, {
        origin: "original",
      });
      assert.ok(originalOnly.every((r) => r.isOriginal));

      const forkOnly = Analyzer.filterAndSortRepos(analyzed, { origin: "fork" });
      assert.deepEqual(
        forkOnly.map((r) => r.name),
        ["legacy-unity-prototype"]
      );

      const gameDomain = Analyzer.filterAndSortRepos(analyzed, {
        domain: "Game / 3D & Graphics",
      });
      assert.ok(gameDomain.length >= 2);
      assert.ok(gameDomain.every((r) => r.domain === "Game / 3D & Graphics"));

      const pythonRepos = Analyzer.filterAndSortRepos(analyzed, {
        language: "python",
      });
      assert.ok(pythonRepos.every((r) => r.language === "Python"));

      const contributeRepos = Analyzer.filterAndSortRepos(analyzed, {
        need: "contribute",
        sort: "need",
      });
      assert.ok(contributeRepos.every((r) => !r.archived));
      for (let i = 1; i < contributeRepos.length; i += 1) {
        assert.ok(
          contributeRepos[i - 1].needScores.contribute >=
            contributeRepos[i].needScores.contribute
        );
      }

      const multiSearch = Analyzer.filterAndSortRepos(analyzed, {
        search: "bedrock fastapi",
      });
      assert.deepEqual(
        multiSearch.map((r) => r.name),
        ["AWS-AI-chatbot"]
      );

      const byStars = Analyzer.filterAndSortRepos(analyzed, { sort: "stars" });
      assert.strictEqual(byStars[0].name, "AWS-AI-chatbot");

      const byForks = Analyzer.filterAndSortRepos(analyzed, { sort: "forks" });
      assert.strictEqual(byForks[0].name, "AWS-AI-chatbot");

      const byName = Analyzer.filterAndSortRepos(analyzed, { sort: "name" });
      assert.ok(
        byName[0].name.localeCompare(byName[byName.length - 1].name) <= 0
      );

      assert.deepEqual(
        analyzed.map((r) => r.name),
        snapshot,
        "Input array must never be mutated"
      );
    });

    it("handles null criteria/options, preserves watchers_count: 0, rejects Infinity/NaN, and folds Vietnamese diacritics in search", () => {
      const edgeRepo = Analyzer.analyzeRepoCapabilities(
        {
          id: 901,
          name: "hoc-sinh-manager\u0007",
          description: "Quản lý học sinh tự động",
          language: "Python",
          stargazers_count: 10,
          watchers_count: 0,
          forks_count: Infinity,
          open_issues_count: NaN,
          created_at: "2026-01-01T00:00:00Z\u0000",
          updated_at: "2026-11-20T00:00:00Z\u0007",
          pushed_at: "2026-11-20T00:00:00Z\t",
          fork: false,
          archived: false,
        },
        undefined,
        null
      );

      assert.strictEqual(edgeRepo.watchers_count, 0);
      assert.strictEqual(edgeRepo.forks_count, 0);
      assert.strictEqual(edgeRepo.open_issues_count, 0);
      assert.strictEqual(edgeRepo.created_at, "2026-01-01T00:00:00Z");
      assert.strictEqual(edgeRepo.updated_at, "2026-11-20T00:00:00Z");
      assert.strictEqual(edgeRepo.pushed_at, "2026-11-20T00:00:00Z");

      const infStarsRepo = Analyzer.analyzeRepoCapabilities({
        name: "bad-numbers",
        stargazers_count: Infinity,
        watchers_count: Infinity,
      });
      assert.strictEqual(infStarsRepo.stargazers_count, 0);
      assert.strictEqual(infStarsRepo.watchers_count, 0);

      const nullCriteriaResult = Analyzer.filterAndSortRepos([edgeRepo], null);
      assert.strictEqual(nullCriteriaResult.length, 1);

      const foldedMatch = Analyzer.filterAndSortRepos([edgeRepo, infStarsRepo], {
        search: "quan ly tu dong",
      });
      assert.deepEqual(
        foldedMatch.map((r) => r.id),
        [901]
      );
    });
  });

  describe("Tier 5 adversarial edge cases", () => {
    it("clamps negative numeric metrics, non-array topics, and invalid updated_at cleanly", () => {
      const weirdRepo = Analyzer.analyzeRepoCapabilities(
        {
          id: 777,
          name: "weird-repo",
          description: "C++ parser for a+b [foo] (bar)",
          language: "C++",
          topics: "bad-non-array",
          stargazers_count: -50,
          forks_count: -12,
          open_issues_count: -3,
          size: -1024,
          updated_at: "not-a-date",
          pushed_at: "still-not-a-date",
          fork: false,
          archived: false,
        },
        undefined,
        { now: FIXED_NOW }
      );

      assert.strictEqual(weirdRepo.stargazers_count, 0);
      assert.strictEqual(weirdRepo.forks_count, 0);
      assert.strictEqual(weirdRepo.open_issues_count, 0);
      assert.strictEqual(weirdRepo.size, 0);
      assert.deepEqual(weirdRepo.topics, []);
      assert.strictEqual(weirdRepo.activityLevel, "dormant");

      const cppMatch = Analyzer.filterAndSortRepos([weirdRepo], {
        search: "C++",
      });
      assert.strictEqual(cppMatch.length, 1);

      const regexMetaMatch = Analyzer.filterAndSortRepos([weirdRepo], {
        search: "a+b [foo] (bar)",
      });
      assert.strictEqual(regexMetaMatch.length, 1);
    });

    it("produces accurate non-contradictory Vietnamese summary for 100% fork profiles", () => {
      const onlyForks = Array.from({ length: 10 }, (_, idx) =>
        Analyzer.analyzeRepoCapabilities(
          {
            id: 2000 + idx,
            name: `forked-lib-${idx}`,
            description: "Forked web component library",
            language: "TypeScript",
            topics: ["react", "frontend"],
            stargazers_count: 5,
            forks_count: 1,
            fork: true,
            archived: false,
            pushed_at: "2026-11-10T00:00:00Z",
          },
          undefined,
          { now: FIXED_NOW }
        )
      );

      const summary = Analyzer.synthesizeUserProfile(
        { login: "pure-forker", name: "Pure Forker", type: "User" },
        onlyForks
      );
      assert.strictEqual(summary.stats.originalRepos, 0);
      assert.strictEqual(summary.stats.forkRepos, 10);
      assert.ok(
        !summary.summary.includes("0 dự án tự viết"),
        `Summary must not contradict 0 original repos: ${summary.summary}`
      );
      assert.ok(summary.summary.includes("Toàn bộ 10 repository công khai"));
    });

    it("returns 0 repos for need: contribute on 100% archived profile and excludes archived from origin: active", () => {
      const archivedRecent = Analyzer.analyzeRepoCapabilities(
        {
          id: 3001,
          name: "archived-recent",
          description: "Archived recently pushed project",
          language: "Python",
          topics: ["ai", "ml"],
          stargazers_count: 100,
          forks_count: 25,
          open_issues_count: 10,
          has_issues: true,
          fork: false,
          archived: true,
          pushed_at: "2026-11-27T00:00:00Z",
        },
        undefined,
        { now: FIXED_NOW }
      );

      assert.strictEqual(archivedRecent.activityLevel, "archived");
      assert.deepEqual(
        Analyzer.filterAndSortRepos([archivedRecent], { need: "contribute" }),
        []
      );
      assert.deepEqual(
        Analyzer.filterAndSortRepos([archivedRecent], { origin: "active" }),
        []
      );
    });

    it("processes massive README (>500KB) quickly without error", () => {
      const bigReadme =
        "# Massive AI Project\nBuilt with PyTorch, FastAPI, Docker, and LangChain.\n" +
        "Detailed documentation paragraph about machine learning pipelines.\n".repeat(10000);
      assert.ok(bigReadme.length > 500 * 1024);

      const t0 = Date.now();
      const analyzed = Analyzer.analyzeRepoCapabilities(
        {
          id: 4001,
          name: "massive-readme-repo",
          description: null,
          language: "Python",
          topics: [],
          fork: false,
          archived: false,
          pushed_at: "2026-11-20T00:00:00Z",
        },
        bigReadme,
        { now: FIXED_NOW }
      );
      const elapsedMs = Date.now() - t0;

      assert.strictEqual(analyzed.domain, "AI / ML & Data");
      assert.ok(elapsedMs < 2000, `Massive README took too long: ${elapsedMs}ms`);
    });
  });
});
