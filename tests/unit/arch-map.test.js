"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const ArchMap = require("../../src/arch-map.js");

function makeDomEnv() {
  const createdElements = [];
  function makeNode(tag, ns) {
    const attrs = {};
    const children = [];
    const listeners = {};
    const classSet = new Set();
    const el = {
      tagName: tag,
      namespaceURI: ns || null,
      children,
      attributes: attrs,
      classList: {
        add(...names) {
          names.forEach((n) => classSet.add(n));
        },
        remove(...names) {
          names.forEach((n) => classSet.delete(n));
        },
        toggle(n, force) {
          if (force === undefined) {
            if (classSet.has(n)) classSet.delete(n);
            else classSet.add(n);
          } else if (force) classSet.add(n);
          else classSet.delete(n);
        },
        contains(n) {
          return classSet.has(n);
        },
      },
      _text: "",
      set textContent(v) {
        this._text = String(v);
      },
      get textContent() {
        return this._text;
      },
      set className(v) {
        String(v || "")
          .split(/\s+/)
          .filter(Boolean)
          .forEach((c) => classSet.add(c));
      },
      get className() {
        return Array.from(classSet).join(" ");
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
      replaceChildren(...nodes) {
        children.length = 0;
        nodes.forEach((n) => children.push(n));
      },
      addEventListener(type, fn) {
        listeners[type] = listeners[type] || [];
        listeners[type].push(fn);
      },
      cloneNode() {
        return makeNode(tag, ns);
      },
      getBoundingClientRect() {
        return { width: 1120, height: 480 };
      },
    };
    createdElements.push(el);
    return el;
  }

  return {
    createdElements,
    doc: {
      createElement(tag) {
        return makeNode(tag, null);
      },
      createElementNS(ns, tag) {
        return makeNode(tag, ns);
      },
    },
    container: makeNode("div", null),
  };
}

describe("KnowProfile.ArchMap", () => {
  it("builds a bounded 4-layer model from profile and analyzed repos", () => {
    const profile = { displayName: "Long Dev", username: "htl" };
    const repos = [
      { name: "ai-agent", domain: "AI / ML & Data", language: "Python", stargazers_count: 50, fork: false },
      { name: "webgl-fps", domain: "Game / 3D & Graphics", language: "JavaScript", stargazers_count: 30, fork: false },
      { name: "cli-tool", domain: "CLI / Tooling", language: "Go", stargazers_count: 10, fork: false },
      { name: "forked-lib", domain: "Web / Frontend", language: "TypeScript", stargazers_count: 200, fork: true },
    ];

    const model = ArchMap.buildArchModel(profile, repos);
    assert.strictEqual(model.userLabel, "Long Dev");
    assert.strictEqual(model.domains.length, 4);
    assert.strictEqual(model.languages.length, 4);
    assert.strictEqual(model.topRepos[0].name, "ai-agent"); // original prioritized over fork
    assert.ok(model.edges.length >= 4);
  });

  it("handles 0-repo profile safely in buildArchModel and renderArchMap", () => {
    const prevDoc = globalThis.document;
    const env = makeDomEnv();
    globalThis.document = env.doc;
    try {
      const result = ArchMap.renderArchMap(env.container, {
        profile: { username: "empty-dev" },
        filteredRepos: [],
      });
      assert.strictEqual(result.svg, null);
      assert.strictEqual(result.model.repos.length, 0);
      assert.strictEqual(env.container.children.length, 1);
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it("renders inline SVG nodes/edges without data: URLs or unsafe attrs", () => {
    const prevDoc = globalThis.document;
    const env = makeDomEnv();
    globalThis.document = env.doc;
    try {
      const result = ArchMap.renderArchMap(env.container, {
        profile: { username: "arch-tester" },
        filteredRepos: [
          { name: "archify", domain: "AI / ML & Data", language: "JavaScript", stargazers_count: 100, fork: false },
          { name: "unity-fps", domain: "Game / 3D & Graphics", language: "C#", stargazers_count: 20, fork: false },
        ],
      });
      assert.ok(result.svg);
      assert.strictEqual(result.svg.tagName, "svg");
      assert.strictEqual(result.svg.namespaceURI, "http://www.w3.org/2000/svg");
      for (const node of env.createdElements) {
        const href = node.getAttribute("href") || node.getAttribute("src") || "";
        assert.ok(!href.toLowerCase().startsWith("data:"));
      }
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it("exports valid Archify v1 showcase architecture JSON spec from repo metadata", () => {
    const spec = ArchMap.buildRepoArchifySpec(
      {
        name: "Know-profile-github",
        domain: "Web / Frontend",
        language: "JavaScript",
        techStack: ["Chart.js", "vis-network"],
        has_pages: true,
        fork: false,
        stargazers_count: 12,
        forks_count: 3,
        strengths: [{ label: "Tài liệu rõ ràng", detail: "Có README & Live Pages" }],
        needScores: { learning: 85, use: 90, fork: 78, contribute: 72 },
      },
      { enrichment: { languages: { JavaScript: 50000, CSS: 20000 } } }
    );

    assert.strictEqual(spec.schema_version, 1);
    assert.strictEqual(spec.diagram_type, "architecture");
    assert.strictEqual(spec.meta.quality_profile, "showcase");
    assert.ok(spec.components.length >= 4);
    assert.ok(spec.boundaries.length === 1);
    assert.ok(spec.connections.length >= 3);
    assert.strictEqual(spec.cards.length, 3);
    for (const c of spec.components) {
      assert.match(c.id, /^[a-zA-Z][a-zA-Z0-9_-]*$/);
    }
  });
});
