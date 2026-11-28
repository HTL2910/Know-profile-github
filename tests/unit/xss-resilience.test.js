"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const Sanitize = require("../../src/sanitize.js");
const Analyzer = require("../../src/analyzer.js");
const xssPayloads = require("../fixtures/xss-payloads.json");

describe("XSS & URL Security Resilience (F9)", () => {
  it("strips every dangerous URL from profile and repository fields via safeHttpUrl", () => {
    assert.strictEqual(Sanitize.safeHttpUrl(xssPayloads.profile.blog), "");
    assert.strictEqual(Sanitize.safeHttpUrl(xssPayloads.profile.avatar_url), "");
    assert.strictEqual(Sanitize.safeHttpUrl(xssPayloads.profile.html_url), "");

    const analyzed = xssPayloads.repos.map((r) =>
      Analyzer.analyzeRepoCapabilities(r, undefined, {
        now: Date.parse("2026-11-28T00:00:00Z"),
      })
    );

    // Repo 601: javascript:80/evil & vbscript:msgbox('xss') & //evil.com & file:///etc/passwd
    assert.strictEqual(analyzed[0].html_url, "");
    assert.strictEqual(analyzed[0].homepage, "");
    assert.strictEqual(analyzed[0].owner.avatar_url, "");
    assert.strictEqual(analyzed[0].owner.html_url, "");

    // Repo 602: valid https html_url kept, data: homepage stripped
    assert.strictEqual(
      analyzed[1].html_url,
      "https://github.com/xss-tester/valid-react-app"
    );
    assert.strictEqual(analyzed[1].homepage, "");

    // Repo 603: protocol-relative //evil.com and %6a%61vascript: stripped
    assert.strictEqual(analyzed[2].html_url, "");
    assert.strictEqual(analyzed[2].homepage, "");
  });

  it("removes control characters and safely processes adversarial payloads through synthesizeUserProfile", () => {
    const analyzed = xssPayloads.repos.map((r) =>
      Analyzer.analyzeRepoCapabilities(r, undefined, {
        now: Date.parse("2026-11-28T00:00:00Z"),
      })
    );
    const summary = Analyzer.synthesizeUserProfile(xssPayloads.profile, analyzed);

    assert.ok(!/[\u0000-\u001f\u007f]/.test(summary.displayName));
    assert.ok(!/[\u0000-\u001f\u007f]/.test(summary.bio));
    assert.ok(!/[\u0000-\u001f\u007f]/.test(summary.summary));

    for (const repo of analyzed) {
      assert.ok(!/[\u0000-\u001f\u007f]/.test(repo.name));
      assert.ok(!/[\u0000-\u001f\u007f]/.test(repo.description));
    }

    for (const flagship of summary.flagshipRepos) {
      if (flagship.html_url) {
        assert.ok(
          flagship.html_url.startsWith("https://") ||
            flagship.html_url.startsWith("http://")
        );
      }
    }
  });
});
