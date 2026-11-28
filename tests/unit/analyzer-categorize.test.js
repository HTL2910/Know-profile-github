"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const Analyzer = require("../../src/analyzer.js");
const readmeSamples = require("../fixtures/readme-samples.json");

describe("KnowProfile.Analyzer — categorizeRepo & constants", () => {
  it("exports exact 11 DOMAINS and 5 NEEDS from PROJECT.md", () => {
    assert.deepEqual(Analyzer.DOMAINS, [
      "AI / ML & Data",
      "Web / Frontend",
      "Backend / API",
      "Game / 3D & Graphics",
      "Mobile",
      "DevOps / Infra",
      "CLI / Tooling",
      "Bot / Automation",
      "Security / Networking",
      "Learning / Docs",
      "Other",
    ]);
    assert.deepEqual(Analyzer.NEEDS, [
      "all",
      "learning",
      "use",
      "fork",
      "contribute",
    ]);
  });

  it("classifies representative repositories into every single one of the 11 DOMAINS", () => {
    const cases = [
      {
        expected: "AI / ML & Data",
        repo: {
          name: "bedrock-rag-agent",
          description: "LLM chatbot using PyTorch and Amazon Bedrock",
          language: "Python",
          topics: ["llm", "rag"],
        },
      },
      {
        expected: "Web / Frontend",
        repo: {
          name: "portfolio-ui",
          description: "Responsive dashboard built with React and Tailwind CSS",
          language: "TypeScript",
          topics: ["react", "frontend"],
        },
      },
      {
        expected: "Backend / API",
        repo: {
          name: "order-service",
          description: "REST API microservice with FastAPI and PostgreSQL",
          language: "Go",
          topics: ["backend", "rest-api"],
        },
      },
      {
        expected: "Game / 3D & Graphics",
        repo: {
          name: "SaveDataUnity",
          description: "Save system for Unity games",
          language: "C#",
          topics: [],
        },
      },
      {
        expected: "Mobile",
        repo: {
          name: "expense-tracker",
          description: "Cross-platform mobile app built with Flutter",
          language: "Dart",
          topics: ["flutter", "mobile"],
        },
      },
      {
        expected: "DevOps / Infra",
        repo: {
          name: "eks-gitops",
          description: "Kubernetes and Terraform infrastructure deployment",
          language: "HCL",
          topics: ["kubernetes", "terraform"],
        },
      },
      {
        expected: "CLI / Tooling",
        repo: {
          name: "fast-linter",
          description: "Terminal CLI utility and code formatter",
          language: "Rust",
          topics: ["cli", "devtools"],
        },
      },
      {
        expected: "Bot / Automation",
        repo: {
          name: "shopee-category-crawler",
          description: "Automated web scraping with Selenium",
          language: "Python",
          topics: ["crawler", "scraping"],
        },
      },
      {
        expected: "Security / Networking",
        repo: {
          name: "tls-audit",
          description: "Automated vulnerability scanner and TLS security audit",
          language: "Go",
          topics: ["security", "vulnerability"],
        },
      },
      {
        expected: "Learning / Docs",
        repo: {
          name: "dsa-study",
          description: "Learn algorithms and interview prep study guide",
          language: "JavaScript",
          topics: ["learning", "dsa"],
        },
      },
      {
        expected: "Other",
        repo: {
          name: "misc-notes",
          description: "-",
          language: null,
          topics: [],
        },
      },
    ];

    const seen = new Set();
    for (const c of cases) {
      const result = Analyzer.categorizeRepo(c.repo);
      assert.strictEqual(
        result.domain,
        c.expected,
        `Repo ${c.repo.name} expected ${c.expected}, got ${result.domain}`
      );
      seen.add(result.domain);
    }
    assert.strictEqual(seen.size, 11);
  });

  it("splits camelCase identifiers and preserves tech symbols like .net and c#", () => {
    const unityCamel = Analyzer.categorizeRepo({
      name: "SaveDataUnity",
      description: "",
      language: "C#",
      topics: [],
    });
    assert.strictEqual(unityCamel.domain, "Game / 3D & Graphics");
    assert.ok(unityCamel.techStack.includes("Unity"));

    const dotnetApi = Analyzer.categorizeRepo({
      name: "billing-service",
      description: "gRPC microservice built with .NET and PostgreSQL",
      language: "C#",
      topics: [],
    });
    assert.strictEqual(dotnetApi.domain, "Backend / API");
  });

  it("lets strong semantic signals override weak language priors (JS Three.js game, Python scraper)", () => {
    const jsGame = Analyzer.categorizeRepo({
      name: "FPS-Zombie-Suong-Mu",
      description: "3D shooter with Three.js and WebGL",
      language: "JavaScript",
      topics: ["webgl"],
    });
    assert.strictEqual(jsGame.domain, "Game / 3D & Graphics");
    assert.ok(jsGame.techStack.includes("Three.js"));
    assert.ok(jsGame.techStack.includes("WebGL"));

    const pyCrawler = Analyzer.categorizeRepo({
      name: "Web-Scraping_Web-Crawling",
      description: "Automated crawler using Selenium",
      language: "Python",
      topics: [],
    });
    assert.strictEqual(pyCrawler.domain, "Bot / Automation");
    assert.ok(pyCrawler.techStack.includes("Selenium"));
  });

  it("uses boundary-safe phrase matching so 'community' does NOT trigger 'unity'", () => {
    const res = Analyzer.categorizeRepo({
      name: "community-forum",
      description: "A community discussion website built with React",
      language: "JavaScript",
      topics: [],
    });
    assert.strictEqual(res.domain, "Web / Frontend");
    assert.ok(!res.techStack.includes("Unity"));
  });

  it("strips badge/shields URLs from readmeText before classifying", () => {
    const res = Analyzer.categorizeRepo(
      {
        name: "community-helper",
        description: "Plain community discussion helper",
        language: "HTML",
        topics: [],
      },
      readmeSamples.badgeUrlNoiseReadme
    );
    assert.notStrictEqual(res.domain, "Game / 3D & Graphics");
    assert.ok(!res.techStack.includes("Unity"));
    assert.ok(!res.techStack.includes("Docker"));
  });

  it("enforces topics > name/description > readme > language precedence and keeps confidence in [0, 1]", () => {
    const topicBeatsLang = Analyzer.categorizeRepo({
      name: "helper-scripts",
      description: "Collection of scripts",
      language: "Python",
      topics: ["devops", "terraform"],
    });
    assert.strictEqual(topicBeatsLang.domain, "DevOps / Infra");

    const langOnly = Analyzer.categorizeRepo({
      name: "mystery-box",
      description: "",
      language: "Python",
      topics: [],
    });
    assert.strictEqual(langOnly.domain, "AI / ML & Data");
    assert.ok(langOnly.confidence <= 0.45);
    assert.ok(langOnly.confidence >= 0.15);

    const multiSignal = Analyzer.categorizeRepo(
      {
        name: "order-fastapi-service",
        description: "Backend REST API with PostgreSQL and Docker",
        language: "Python",
        topics: ["backend", "fastapi"],
      },
      readmeSamples.fastapiDockerReadme
    );
    assert.strictEqual(multiSignal.domain, "Backend / API");
    assert.ok(multiSignal.secondaryDomains.includes("DevOps / Infra"));
    assert.ok(multiSignal.confidence > langOnly.confidence);
    assert.ok(multiSignal.confidence <= 1);
  });

  it("matches hyphenated repo names without topics and preserves c++/g++ tokens", () => {
    const rn = Analyzer.categorizeRepo({
      name: "react-native-starter",
      description: "",
      language: "TypeScript",
      topics: [],
    });
    assert.strictEqual(rn.domain, "Mobile");
    assert.ok(rn.techStack.includes("React Native"));
    assert.ok(rn.techStack.includes("TypeScript"));

    const ext = Analyzer.categorizeRepo({
      name: "my-chrome-extension",
      description: "Automates tabs",
      language: "JavaScript",
      topics: [],
    });
    assert.strictEqual(ext.domain, "Bot / Automation");
    assert.ok(ext.techStack.includes("Chrome Extensions"));

    const gha = Analyzer.categorizeRepo({
      name: "github-actions-deploy",
      description: "Reusable deploy pipeline",
      language: null,
      topics: [],
    });
    assert.strictEqual(gha.domain, "DevOps / Infra");
    assert.ok(gha.techStack.includes("GitHub Actions"));

    const cppDesc = Analyzer.categorizeRepo({
      name: "my-lib",
      description: "Written in C++.",
      language: null,
      topics: [],
    });
    assert.strictEqual(cppDesc.domain, "CLI / Tooling");
    assert.ok(cppDesc.techStack.includes("C++"));

    const cppTopic = Analyzer.categorizeRepo({
      name: "native-tool",
      description: "",
      language: null,
      topics: ["c++"],
    });
    assert.strictEqual(cppTopic.domain, "CLI / Tooling");
    assert.ok(cppTopic.techStack.includes("C++"));
  });

  it("prevents false-positive tech/domain matches for Minecraft Bedrock, MPEG TS, and Telegram mini app", () => {
    const mcBedrock = Analyzer.categorizeRepo({
      name: "minecraft-bedrock-addon",
      description: "Minecraft Bedrock server plugin",
      language: "JavaScript",
      topics: ["bedrock", "minecraft"],
    });
    assert.notStrictEqual(mcBedrock.domain, "AI / ML & Data");
    assert.ok(!mcBedrock.techStack.includes("AWS Bedrock"));

    const mpegTs = Analyzer.categorizeRepo({
      name: "mpeg-ts-demuxer",
      description: "Demux MPEG TS video chunks",
      language: "C",
      topics: ["mpeg", "ts"],
    });
    assert.ok(!mpegTs.techStack.includes("TypeScript"));

    const tsxRepo = Analyzer.categorizeRepo({
      name: "strict-config",
      description: "Typed runner with tsconfig and app.ts",
      language: null,
      topics: [],
    });
    assert.ok(tsxRepo.techStack.includes("TypeScript"));

    const tgMini = Analyzer.categorizeRepo({
      name: "telegram-mini-app",
      description: "Telegram mini app bot",
      language: "JavaScript",
      topics: ["mini-app", "telegram"],
    });
    assert.ok(!tgMini.techStack.includes("Zalo Mini App"));

    const zaloMini = Analyzer.categorizeRepo({
      name: "shop-zmp",
      description: "Mini app built with zmp-sdk for Zalo",
      language: "TypeScript",
      topics: ["zalo-mini-app"],
    });
    assert.ok(zaloMini.techStack.includes("Zalo Mini App"));
  });
});
