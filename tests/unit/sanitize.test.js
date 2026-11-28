"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const Sanitize = require("../../src/sanitize.js");
const readmeSamples = require("../fixtures/readme-samples.json");

describe("KnowProfile.Sanitize", () => {
  it("exposes UMD-lite globalThis.KnowProfile.Sanitize", () => {
    assert.ok(globalThis.KnowProfile);
    assert.strictEqual(globalThis.KnowProfile.Sanitize, Sanitize);
  });

  describe("extractUsername", () => {
    it("extracts plain usernames, padded strings, and @handles", () => {
      assert.strictEqual(Sanitize.extractUsername("octocat"), "octocat");
      assert.strictEqual(Sanitize.extractUsername("  HTL2910  "), "HTL2910");
      assert.strictEqual(Sanitize.extractUsername("@HTL2910"), "HTL2910");
      assert.strictEqual(Sanitize.extractUsername("@a-b-c"), "a-b-c");
    });

    it("extracts usernames from GitHub profile, repo, gist, and API URLs", () => {
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/HTL2910"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/HTL2910/"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername(
          "https://github.com/HTL2910?tab=repositories#top"
        ),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername(
          "https://github.com/HTL2910/Know-profile-github/blob/main/README.md"
        ),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("github.com/HTL2910"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("www.github.com/HTL2910"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("gist.github.com/HTL2910"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/orgs/vercel/repositories"),
        "vercel"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/users/octocat"),
        "octocat"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://api.github.com/users/octocat"),
        "octocat"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://api.github.com/orgs/vercel"),
        "vercel"
      );
      assert.strictEqual(
        Sanitize.extractUsername("HTL2910/Know-profile-github"),
        "HTL2910"
      );
    });

    it("rejects empty, non-GitHub hosts, reserved paths, and control/scheme inputs", () => {
      const invalidInputs = [
        "",
        "   ",
        null,
        undefined,
        123,
        "https://github.com/",
        "https://github.com/settings",
        "https://github.com/explore",
        "https://github.com/trending",
        "https://gitlab.com/octocat",
        "https://evilgithub.com/octocat",
        "https://api.github.com/repos/octocat/hello",
        "javascript:alert(1)",
        "mailto:user@example.com",
        "/octocat",
        "octo cat",
        "octocat\n",
        "git@github.com:HTL2910/Know-profile-github.git",
        "\uFEFFoctocat",
        "https://github.com/HTL2910\u200B",
        "https://user:pass@github.com/HTL2910",
        "https://github.com/orgs/settings",
        "https://github.com/users/explore",
        "https://api.github.com/orgs/settings",
        "https://api.github.com/users/login",
      ];
      for (const bad of invalidInputs) {
        assert.strictEqual(
          Sanitize.extractUsername(bad),
          "",
          `Expected empty string for ${JSON.stringify(bad)}`
        );
      }
    });

    it("safely decodes percent-encoded valid usernames and rejects malformed/reserved encoded paths", () => {
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/%48TL2910"),
        "HTL2910"
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/orgs/%73ettings"),
        ""
      );
      assert.strictEqual(
        Sanitize.extractUsername("https://github.com/HTL2910%0A"),
        ""
      );
    });
  });

  describe("isValidGithubUsername", () => {
    it("accepts valid 1..39 char usernames", () => {
      assert.strictEqual(Sanitize.isValidGithubUsername("a"), true);
      assert.strictEqual(Sanitize.isValidGithubUsername("HTL2910"), true);
      assert.strictEqual(Sanitize.isValidGithubUsername("a-b-c"), true);
      assert.strictEqual(Sanitize.isValidGithubUsername("a".repeat(39)), true);
    });

    it("rejects invalid hyphens, underscores, >39 chars, and non-strings", () => {
      const invalid = [
        "",
        "-abc",
        "abc-",
        "a--b",
        "user_name",
        "a".repeat(40),
        "octo.cat",
        null,
        undefined,
        123,
      ];
      for (const name of invalid) {
        assert.strictEqual(
          Sanitize.isValidGithubUsername(name),
          false,
          `Expected false for ${JSON.stringify(name)}`
        );
      }
    });
  });

  describe("parseGithubInput", () => {
    it("returns ok:true with normalized username for valid inputs", () => {
      assert.deepEqual(Sanitize.parseGithubInput("https://github.com/HTL2910/"), {
        ok: true,
        username: "HTL2910",
        error: null,
      });
      assert.deepEqual(Sanitize.parseGithubInput("@octocat"), {
        ok: true,
        username: "octocat",
        error: null,
      });
    });

    it("returns ok:false with user-facing error for empty or invalid inputs", () => {
      const emptyRes = Sanitize.parseGithubInput("   ");
      assert.strictEqual(emptyRes.ok, false);
      assert.strictEqual(emptyRes.username, "");
      assert.ok(typeof emptyRes.error === "string" && emptyRes.error.length > 0);

      const badUrlRes = Sanitize.parseGithubInput("https://gitlab.com/octocat");
      assert.strictEqual(badUrlRes.ok, false);
      assert.strictEqual(badUrlRes.username, "");

      const badSyntaxRes = Sanitize.parseGithubInput("https://github.com/bad--user");
      assert.strictEqual(badSyntaxRes.ok, false);
      assert.strictEqual(badSyntaxRes.username, "");
    });
  });

  describe("safeHttpUrl", () => {
    it("allows valid http/https URLs and normalizes scheme-less domain hosts", () => {
      assert.strictEqual(
        Sanitize.safeHttpUrl("https://github.com/HTL2910"),
        "https://github.com/HTL2910"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("http://example.com/a?b=1#c"),
        "http://example.com/a?b=1#c"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("hathanhlong2910.itch.io"),
        "https://hathanhlong2910.itch.io/"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("example.com:8080/app"),
        "https://example.com:8080/app"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("localhost:3000/api"),
        "https://localhost:3000/api"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("tiếngviệt.vn"),
        "https://xn--tingvit-5t4cyc.vn/"
      );
      assert.strictEqual(
        Sanitize.safeHttpUrl("münchen.de:8080/path"),
        "https://xn--mnchen-3ya.de:8080/path"
      );
    });

    it("rejects dangerous schemes, control chars, zero-width chars, userinfo, protocol-relative, and obfuscated URLs BEFORE https fallback", () => {
      const dangerous = [
        "",
        "   ",
        null,
        undefined,
        "javascript:alert(1)",
        "JaVaScRiPt:alert(1)",
        "javascript:80/foo",
        "java.script:alert(1)",
        "example.com:99999/app",
        "tiếngviệt.vn:99999/app",
        "tiếngviệt",
        "java\tscript:alert(1)",
        "java\nscript:alert(1)",
        "\u0001javascript:alert(1)",
        "\uFEFFhttps://github.com",
        "https://evil\u200B.com/path",
        "https://evil\u200D.com/path",
        "https://github.com@evil.com/HTL2910",
        "https://user:pass@evil.com",
        "https://:pass@evil.com",
        "data:text/html,<script>alert(1)</script>",
        "data:123",
        "vbscript:msgbox(1)",
        "file:///etc/passwd",
        "ftp://example.com/file",
        "mailto:test@example.com",
        "http:evil.com",
        "https:evil.com",
        "//evil.com",
        "/relative/path",
        "\\unc\\host",
        "hello world",
        "%6a%61vascript:alert(1)",
        "user@evil.com",
        "notahost",
        "blob:https://example.com/12345",
        "filesystem:https://example.com/temporary/a.html",
        "&#106;avascript:alert(1)",
        { href: "https://example.com" },
        ["https://example.com"],
      ];
      for (const bad of dangerous) {
        assert.strictEqual(
          Sanitize.safeHttpUrl(bad),
          "",
          `Expected "" for dangerous URL ${JSON.stringify(bad)}`
        );
      }
    });
  });

  describe("cleanText", () => {
    it("coerces null/undefined, collapses control chars/whitespace, and truncates cleanly", () => {
      assert.strictEqual(Sanitize.cleanText(null), "");
      assert.strictEqual(Sanitize.cleanText(undefined), "");
      assert.strictEqual(
        Sanitize.cleanText("  Hello\u0000\u0007\n\t world  "),
        "Hello world"
      );
      const truncated = Sanitize.cleanText(
        "This is a fairly long description for testing clean truncation",
        28
      );
      assert.ok(truncated.length <= 28);
      assert.ok(truncated.endsWith("…"));
      assert.strictEqual(Sanitize.cleanText("abcdef", 1), "…");
    });
  });

  describe("decodeBase64Utf8", () => {
    it("decodes chunked GitHub base64 README preserving Vietnamese diacritics and 4-byte emoji", () => {
      const decoded = Sanitize.decodeBase64Utf8(
        readmeSamples.vietnameseWithEmoji.base64Chunked
      );
      assert.strictEqual(decoded, readmeSamples.vietnameseWithEmoji.rawText);
    });

    it("handles empty, null, and malformed base64 safely", () => {
      assert.strictEqual(Sanitize.decodeBase64Utf8(""), "");
      assert.strictEqual(Sanitize.decodeBase64Utf8(null), "");
      assert.strictEqual(Sanitize.decodeBase64Utf8("%%%not-base64%%%"), "");
      assert.strictEqual(Sanitize.decodeBase64Utf8("a"), "");
      assert.strictEqual(Sanitize.decodeBase64Utf8("===="), "");
      assert.strictEqual(Sanitize.decodeBase64Utf8("YQ=YQ=="), "");
    });
  });
});
