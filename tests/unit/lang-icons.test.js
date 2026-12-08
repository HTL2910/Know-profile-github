"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const LangIcons = require("../../src/lang-icons.js");

function createFakeSvgDoc() {
  function makeNode(tag, ns) {
    const attrs = {};
    const children = [];
    return {
      tagName: tag,
      namespaceURI: ns || null,
      style: {
        _props: {},
        setProperty(k, v) {
          this._props[k] = v;
        },
        getPropertyValue(k) {
          return this._props[k] || "";
        },
      },
      children,
      className: "",
      type: "",
      _text: "",
      set textContent(v) {
        this._text = String(v);
      },
      get textContent() {
        if (this.children.length > 0) {
          return this.children.map((c) => c.textContent).join("");
        }
        return this._text;
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      getAttribute(k) {
        return attrs[k];
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
    };
  }
  return {
    createElement(tag) {
      return makeNode(tag, null);
    },
    createElementNS(ns, tag) {
      return makeNode(tag, ns);
    },
  };
}

describe("KnowProfile.LangIcons", () => {
  it("resolves known languages and common aliases case-insensitively", () => {
    const js = LangIcons.getLangMeta("JavaScript");
    assert.strictEqual(js.key, "javascript");
    assert.strictEqual(js.iconType, "js");
    assert.strictEqual(js.label, "JavaScript");

    const tsAlias = LangIcons.getLangMeta("tsx");
    assert.strictEqual(tsAlias.key, "typescript");
    assert.strictEqual(tsAlias.label, "tsx");

    const csharp = LangIcons.getLangMeta("C#");
    assert.strictEqual(csharp.key, "c#");
    assert.strictEqual(csharp.iconType, "csharp");
  });

  it("returns deterministic fallback for unknown languages and slate emblem for empty/(None)", () => {
    const a1 = LangIcons.getLangMeta("CarbonLang");
    const a2 = LangIcons.getLangMeta("carbonlang");
    assert.strictEqual(a1.color, a2.color);
    assert.strictEqual(a1.iconType, "brackets");

    const empty = LangIcons.getLangMeta("(None)");
    assert.strictEqual(empty.key, "none");
    assert.strictEqual(empty.iconType, "code");
  });

  it("builds SVG avatar and badge without <text> nodes or data: URLs", () => {
    const prevDoc = globalThis.document;
    globalThis.document = createFakeSvgDoc();
    try {
      const avatar = LangIcons.createLangAvatar("Python", 24);
      assert.strictEqual(avatar.className, "lang-avatar");
      assert.strictEqual(avatar.getAttribute("aria-hidden"), "true");
      assert.strictEqual(avatar.children.length, 1);

      const svg = avatar.children[0];
      assert.strictEqual(svg.tagName, "svg");
      assert.strictEqual(svg.namespaceURI, "http://www.w3.org/2000/svg");
      assert.ok(svg.children.length > 0);
      for (const node of svg.children) {
        assert.notStrictEqual(node.tagName.toLowerCase(), "text");
      }

      const badge = LangIcons.createLangBadge("TypeScript", {
        size: 20,
        suffix: " (14)",
      });
      assert.strictEqual(badge.className, "lang-badge");
      assert.strictEqual(badge.textContent, "TypeScript (14)");
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
