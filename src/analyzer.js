(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  let sanitize = ns.Sanitize;
  if (!sanitize && typeof require === "function") {
    sanitize = require("./sanitize.js");
  }
  const api = factory(sanitize);
  ns.Analyzer = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (Sanitize) {
  "use strict";

  const DOMAINS = Object.freeze([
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

  const NEEDS = Object.freeze(["all", "learning", "use", "fork", "contribute"]);

  const NEED_META = Object.freeze({
    all: { label: "Tất cả", description: "Hiển thị toàn bộ repository" },
    learning: {
      label: "Học tập & Tham khảo",
      description: "Code rõ ràng, có tài liệu hoặc ví dụ dễ học",
    },
    use: {
      label: "Sử dụng trực tiếp",
      description: "Có demo/Pages, công cụ chạy được hoặc hướng dẫn cài đặt",
    },
    fork: {
      label: "Fork về cải tiến",
      description: "Mã nguồn gốc, có giấy phép mở hoặc template dễ mở rộng",
    },
    contribute: {
      label: "Đóng góp / Nghiên cứu",
      description: "Dự án đang hoạt động, có issue mở và cộng đồng quan tâm",
    },
  });

  const DOMAIN_RULES = [
    {
      domain: "AI / ML & Data",
      topics: new Set([
        "ai",
        "ml",
        "machine-learning",
        "deep-learning",
        "llm",
        "gpt",
        "openai",
        "aws-bedrock",
        "amazon-bedrock",
        "bedrock-agent",
        "bedrock-runtime",
        "gemini",
        "claude",
        "nlp",
        "computer-vision",
        "data-science",
        "pytorch",
        "tensorflow",
        "onnx",
        "gnn",
        "opencv",
        "rag",
        "agent",
        "agents",
        "whisper",
        "langchain",
        "huggingface",
        "ocr",
        "pandas",
        "scikit-learn",
        "recommender",
        "neural-network",
      ]),
      tokens: new Set([
        "ai",
        "ml",
        "llm",
        "llms",
        "gpt",
        "openai",
        "aws-bedrock",
        "amazon-bedrock",
        "bedrock-agent",
        "bedrock-runtime",
        "gemini",
        "claude",
        "nlp",
        "onnx",
        "gnn",
        "opencv",
        "chatbot",
        "rag",
        "agent",
        "agents",
        "whisper",
        "pytorch",
        "tensorflow",
        "langchain",
        "huggingface",
        "ocr",
        "pandas",
        "numpy",
        "recommender",
        "neural",
        "embedding",
        "embeddings",
        "transformer",
        "transformers",
        "classifier",
        "yolo",
      ]),
      phrases: [
        "machine learning",
        "deep learning",
        "data science",
        "computer vision",
        "voice agent",
        "neural network",
        "amazon bedrock",
        "aws bedrock",
        "bedrock agent",
        "bedrock runtime",
        "google gemini",
        "scikit learn",
        "recommend system",
        "recommendation system",
        "large language model",
      ],
      languages: {
        "jupyter notebook": 2.2,
        r: 1.6,
        julia: 1.6,
        matlab: 1.6,
        python: 1.0,
      },
    },
    {
      domain: "Web / Frontend",
      topics: new Set([
        "react",
        "nextjs",
        "next-js",
        "vue",
        "vuejs",
        "svelte",
        "angular",
        "astro",
        "tailwind",
        "tailwindcss",
        "frontend",
        "web",
        "webapp",
        "web-app",
        "html",
        "css",
        "scss",
        "dashboard",
        "ui",
        "ux",
        "landing-page",
        "portfolio",
        "spa",
        "vite",
        "webpack",
        "redux",
      ]),
      tokens: new Set([
        "react",
        "reactjs",
        "nextjs",
        "next.js",
        "vue",
        "vuejs",
        "vue.js",
        "svelte",
        "angular",
        "astro",
        "tailwind",
        "tailwindcss",
        "frontend",
        "html",
        "html5",
        "css",
        "css3",
        "scss",
        "dashboard",
        "ui",
        "ux",
        "portfolio",
        "spa",
        "vite",
        "webpack",
        "redux",
        "website",
        "webapp",
      ]),
      phrases: [
        "next js",
        "next.js",
        "vue js",
        "landing page",
        "web app",
        "tailwind css",
        "responsive ui",
        "single page application",
      ],
      languages: {
        html: 1.8,
        css: 1.8,
        scss: 1.8,
        vue: 1.8,
        svelte: 1.8,
        astro: 1.8,
        javascript: 1.0,
        typescript: 1.0,
      },
    },
    {
      domain: "Backend / API",
      topics: new Set([
        "backend",
        "api",
        "rest-api",
        "graphql",
        "grpc",
        "microservice",
        "microservices",
        "fastapi",
        "django",
        "flask",
        "express",
        "nestjs",
        "spring",
        "spring-boot",
        "aspnet",
        "dotnet",
        "postgres",
        "postgresql",
        "mongodb",
        "redis",
        "prisma",
        "orm",
        "server",
        "database",
        "sql",
        "supabase",
        "firebase",
        "auth-server",
      ]),
      tokens: new Set([
        "backend",
        "api",
        "apis",
        "rest",
        "restful",
        "graphql",
        "grpc",
        "microservice",
        "microservices",
        "fastapi",
        "django",
        "flask",
        "express",
        "expressjs",
        "nestjs",
        "spring",
        "aspnet",
        ".net",
        "dotnet",
        "postgres",
        "postgresql",
        "mongodb",
        "redis",
        "prisma",
        "orm",
        "server",
        "database",
        "sql",
        "sqlite",
        "mysql",
        "supabase",
        "firebase",
        "webhook",
        "webhooks",
      ]),
      phrases: [
        "rest api",
        "spring boot",
        "node.js",
        "node js",
        "auth server",
        "web server",
        "api gateway",
        "backend service",
      ],
      languages: {
        go: 1.4,
        java: 1.4,
        php: 1.4,
        ruby: 1.4,
        elixir: 1.4,
        scala: 1.4,
        "c#": 0.7,
      },
    },
    {
      domain: "Game / 3D & Graphics",
      topics: new Set([
        "unity",
        "unity3d",
        "unreal",
        "godot",
        "game",
        "gamedev",
        "shader",
        "shaderlab",
        "hlsl",
        "glsl",
        "webgl",
        "threejs",
        "pixijs",
        "phaser",
        "fps",
        "rpg",
        "dungeon",
        "survivor",
        "zombie",
        "platformer",
        "metroidvania",
        "urp",
        "hdrp",
        "photon",
        "3d",
        "2d",
        "3d-graphics",
        "raytracing",
        "blender",
        "itch-io",
      ]),
      tokens: new Set([
        "unity",
        "unity3d",
        "unreal",
        "godot",
        "game",
        "games",
        "gamedev",
        "shader",
        "shaders",
        "shaderlab",
        "hlsl",
        "glsl",
        "webgl",
        "threejs",
        "three.js",
        "pixijs",
        "phaser",
        "fps",
        "rpg",
        "dungeon",
        "survivor",
        "zombie",
        "platformer",
        "metroidvania",
        "urp",
        "hdrp",
        "photon",
        "raytracing",
        "blender",
        "2d",
        "3d",
      ]),
      phrases: [
        "three js",
        "three.js",
        "unreal engine",
        "itch io",
        "itch.io",
        "game engine",
        "3d graphics",
        "farming game",
      ],
      languages: {
        shaderlab: 2.5,
        hlsl: 2.5,
        glsl: 2.5,
        gdscript: 2.5,
        "c#": 0.8,
      },
    },
    {
      domain: "Mobile",
      topics: new Set([
        "android",
        "ios",
        "mobile",
        "mobile-app",
        "flutter",
        "dart",
        "react-native",
        "expo",
        "swiftui",
        "jetpack-compose",
        "apk",
        "ipa",
        "xamarin",
        "ionic",
        "capacitor",
      ]),
      tokens: new Set([
        "android",
        "ios",
        "mobile",
        "flutter",
        "dart",
        "expo",
        "swiftui",
        "apk",
        "ipa",
        "xamarin",
        "ionic",
        "capacitor",
        "kotlin",
      ]),
      phrases: [
        "react native",
        "jetpack compose",
        "mobile app",
        "android app",
        "ios app",
      ],
      languages: {
        dart: 2.2,
        swift: 2.2,
        kotlin: 2.2,
        "objective-c": 2.2,
      },
    },
    {
      domain: "DevOps / Infra",
      topics: new Set([
        "docker",
        "kubernetes",
        "k8s",
        "terraform",
        "ansible",
        "helm",
        "ci-cd",
        "cicd",
        "github-actions",
        "jenkins",
        "devops",
        "infra",
        "infrastructure",
        "iac",
        "aws",
        "gcp",
        "azure",
        "nginx",
        "prometheus",
        "grafana",
        "linux",
        "kernel",
        "systemd",
        "deployment",
        "serverless",
        "cloud",
      ]),
      tokens: new Set([
        "docker",
        "dockerfile",
        "kubernetes",
        "k8s",
        "terraform",
        "ansible",
        "helm",
        "cicd",
        "ci/cd",
        "jenkins",
        "devops",
        "infra",
        "infrastructure",
        "iac",
        "aws",
        "gcp",
        "azure",
        "nginx",
        "prometheus",
        "grafana",
        "linux",
        "kernel",
        "systemd",
        "deployment",
        "serverless",
        "cloud",
        "compose",
      ]),
      phrases: [
        "github actions",
        "docker compose",
        "ci cd",
        "ci/cd",
        "infrastructure as code",
      ],
      languages: {
        dockerfile: 2.4,
        hcl: 2.4,
        nix: 2.4,
        bicep: 2.4,
      },
    },
    {
      domain: "CLI / Tooling",
      topics: new Set([
        "cli",
        "terminal",
        "shell",
        "bash",
        "zsh",
        "devtools",
        "vscode-extension",
        "vsix",
        "sdk",
        "library",
        "package",
        "utility",
        "tooling",
        "linter",
        "formatter",
        "compiler",
        "parser",
        "bundler",
        "benchmark",
        "test-runner",
        "git-hook",
        "tui",
      ]),
      tokens: new Set([
        "cli",
        "terminal",
        "shell",
        "bash",
        "zsh",
        "devtools",
        "vsix",
        "sdk",
        "linter",
        "formatter",
        "compiler",
        "parser",
        "bundler",
        "benchmark",
        "tui",
        "tooling",
        "utility",
        "c++",
        "g++",
      ]),
      phrases: [
        "command line",
        "vscode extension",
        "test runner",
        "git hook",
        "cli tool",
      ],
      languages: {
        shell: 1.6,
        powershell: 1.6,
        makefile: 1.6,
        cmake: 1.6,
        batchfile: 1.6,
        rust: 1.1,
        c: 1.1,
        "c++": 1.1,
      },
    },
    {
      domain: "Bot / Automation",
      topics: new Set([
        "bot",
        "zalo",
        "miniapp",
        "mini-app",
        "telegram",
        "telegram-bot",
        "discord",
        "discord-bot",
        "slack-bot",
        "crawler",
        "scraper",
        "scraping",
        "crawling",
        "automation",
        "autofill",
        "rpa",
        "selenium",
        "playwright",
        "puppeteer",
        "beautifulsoup",
        "chrome-extension",
        "browser-extension",
        "userscript",
        "workflow",
        "proxy",
      ]),
      tokens: new Set([
        "bot",
        "bots",
        "zalo",
        "miniapp",
        "telegram",
        "discord",
        "crawler",
        "crawling",
        "scraper",
        "scraping",
        "automation",
        "automate",
        "autofill",
        "rpa",
        "selenium",
        "playwright",
        "puppeteer",
        "beautifulsoup",
        "userscript",
        "proxy",
        "proxies",
      ]),
      phrases: [
        "mini app",
        "chrome extension",
        "browser extension",
        "telegram bot",
        "discord bot",
        "slack bot",
        "web scraping",
        "web crawling",
      ],
      languages: {},
    },
    {
      domain: "Security / Networking",
      topics: new Set([
        "security",
        "cybersecurity",
        "infosec",
        "pentest",
        "ctf",
        "vulnerability",
        "exploit",
        "scanner",
        "audit",
        "cryptography",
        "crypto",
        "encryption",
        "jwt",
        "oauth",
        "xss",
        "csrf",
        "firewall",
        "vpn",
        "proxy-server",
        "networking",
        "socket",
        "tcp",
        "tls",
        "ssl",
        "ids",
        "malware-analysis",
        "zero-trust",
      ]),
      tokens: new Set([
        "security",
        "cybersecurity",
        "infosec",
        "pentest",
        "ctf",
        "vulnerability",
        "exploit",
        "scanner",
        "audit",
        "cryptography",
        "encryption",
        "decrypt",
        "jwt",
        "oauth",
        "xss",
        "csrf",
        "firewall",
        "vpn",
        "networking",
        "socket",
        "tcp",
        "tls",
        "ssl",
        "ids",
        "hardening",
      ]),
      phrases: [
        "malware analysis",
        "zero trust",
        "proxy server",
        "port scanner",
        "security audit",
        "penetration testing",
      ],
      languages: {},
    },
    {
      domain: "Learning / Docs",
      topics: new Set([
        "learning",
        "learn",
        "tutorial",
        "course",
        "bootcamp",
        "udemy",
        "coursera",
        "awesome",
        "awesome-list",
        "cheatsheet",
        "roadmap",
        "documentation",
        "docs",
        "guide",
        "examples",
        "demo",
        "study",
        "homework",
        "assignment",
        "interview",
        "leetcode",
        "dsa",
        "algorithm",
        "algorithms",
      ]),
      tokens: new Set([
        "learning",
        "learn",
        "tutorial",
        "tutorials",
        "course",
        "courses",
        "bootcamp",
        "udemy",
        "coursera",
        "awesome",
        "cheatsheet",
        "roadmap",
        "documentation",
        "docs",
        "guide",
        "examples",
        "study",
        "homework",
        "assignment",
        "interview",
        "leetcode",
        "dsa",
        "algorithm",
        "algorithms",
        "hoc",
        "practice",
        "exercises",
        "exercise",
        "syllabus",
      ]),
      phrases: [
        "awesome list",
        "do an",
        "giao trinh",
        "tai lieu",
        "bai tap",
        "study guide",
        "cheat sheet",
        "interview prep",
        "job test",
      ],
      languages: {
        markdown: 2.0,
        tex: 2.0,
      },
    },
  ];

  const AWS_AI_CONTEXT_TOKENS = new Set([
    "aws",
    "amazon",
    "ai",
    "ml",
    "llm",
    "llms",
    "rag",
    "agent",
    "agents",
    "chatbot",
    "langchain",
    "anthropic",
    "claude",
    "sagemaker",
    "boto3",
  ]);

  function hasAnyToken(tokenSet, candidates) {
    for (const item of candidates) {
      if (tokenSet.has(item)) {
        return true;
      }
    }
    return false;
  }

  function hasStandaloneReactSignal(paddedPhrase, tokensSet) {
    if (tokensSet && tokensSet.has("reactjs")) {
      return true;
    }
    if (!paddedPhrase || !paddedPhrase.includes(" react ")) {
      return false;
    }
    if (!paddedPhrase.includes(" react native ")) {
      return true;
    }
    const stripped = paddedPhrase.replace(/\breact native\b/g, " ");
    return /\breact\b/.test(stripped);
  }

  const TECH_STACK_RULES = [
    { name: "Unity", tokens: new Set(["unity", "unity3d", "shaderlab", "urp", "hdrp", "photon"]), phrases: ["unity"] },
    { name: "Three.js", tokens: new Set(["threejs", "three.js"]), phrases: ["three js", "three.js"] },
    { name: "WebGL", tokens: new Set(["webgl"]), phrases: ["webgl"] },
    { name: "PixiJS", tokens: new Set(["pixijs"]), phrases: ["pixi js", "pixijs"] },
    { name: "Godot", tokens: new Set(["godot", "gdscript"]), phrases: ["godot"] },
    { name: "Unreal Engine", tokens: new Set(["unreal"]), phrases: ["unreal engine"] },
    {
      name: "AWS Bedrock",
      tokens: new Set(["aws-bedrock", "amazon-bedrock", "bedrock-agent", "bedrock-runtime"]),
      phrases: ["amazon bedrock", "aws bedrock", "bedrock agent", "bedrock runtime"],
      customMatch: (combinedTokens) =>
        combinedTokens.has("bedrock") &&
        !combinedTokens.has("minecraft") &&
        hasAnyToken(combinedTokens, AWS_AI_CONTEXT_TOKENS),
    },
    { name: "Google Gemini", tokens: new Set(["gemini"]), phrases: ["gemini api", "google gemini"] },
    { name: "LLM & Agents", tokens: new Set(["openai", "llm", "llms", "gpt", "agent", "agents", "claude", "rag"]), phrases: ["openai", "voice agent", "large language model"] },
    { name: "PyTorch", tokens: new Set(["pytorch"]), phrases: ["pytorch"] },
    { name: "TensorFlow", tokens: new Set(["tensorflow", "keras"]), phrases: ["tensorflow"] },
    { name: "ONNX", tokens: new Set(["onnx"]), phrases: ["onnx"] },
    { name: "OpenCV", tokens: new Set(["opencv"]), phrases: ["opencv"] },
    { name: "LangChain", tokens: new Set(["langchain"]), phrases: ["langchain"] },
    { name: "Hugging Face", tokens: new Set(["huggingface"]), phrases: ["hugging face"] },
    {
      name: "React",
      tokens: new Set(["reactjs"]),
      phrases: [],
      customMatch: (combinedTokens, paddedChunks) =>
        paddedChunks.some((chunk) => hasStandaloneReactSignal(chunk, combinedTokens)),
    },
    { name: "Next.js", tokens: new Set(["nextjs", "next.js"]), phrases: ["next js", "next.js"] },
    { name: "Vue", tokens: new Set(["vue", "vuejs", "vue.js"]), phrases: ["vue js", "vue.js"] },
    { name: "Svelte", tokens: new Set(["svelte", "sveltekit"]), phrases: ["svelte"] },
    { name: "Angular", tokens: new Set(["angular"]), phrases: ["angular"] },
    { name: "Tailwind CSS", tokens: new Set(["tailwind", "tailwindcss"]), phrases: ["tailwind css", "tailwind"] },
    {
      name: "TypeScript",
      tokens: new Set(["typescript", "tsconfig", "tsx"]),
      phrases: ["typescript"],
      customMatch: (combinedTokens) => {
        for (const tok of combinedTokens) {
          if (/^(?:[a-z0-9_*-]+)?\.tsx?$/i.test(tok)) {
            return true;
          }
        }
        return false;
      },
    },
    { name: "C++", tokens: new Set(["c++", "g++"]), phrases: [] },
    { name: "Node.js", tokens: new Set(["nodejs", "node.js"]), phrases: ["node js", "node.js"] },
    { name: "Express", tokens: new Set(["express", "expressjs"]), phrases: ["express js", "express.js"] },
    { name: "NestJS", tokens: new Set(["nestjs"]), phrases: ["nestjs", "nest js"] },
    { name: "FastAPI", tokens: new Set(["fastapi"]), phrases: ["fastapi"] },
    { name: "Django", tokens: new Set(["django"]), phrases: ["django"] },
    { name: "Flask", tokens: new Set(["flask"]), phrases: ["flask"] },
    { name: "PostgreSQL", tokens: new Set(["postgres", "postgresql"]), phrases: ["postgresql", "postgres"] },
    { name: "MongoDB", tokens: new Set(["mongodb", "mongoose"]), phrases: ["mongodb"] },
    { name: "Redis", tokens: new Set(["redis"]), phrases: ["redis"] },
    { name: "Docker", tokens: new Set(["docker", "dockerfile"]), phrases: ["docker", "docker compose"] },
    { name: "Kubernetes", tokens: new Set(["kubernetes", "k8s"]), phrases: ["kubernetes"] },
    { name: "Terraform", tokens: new Set(["terraform"]), phrases: ["terraform"] },
    { name: "GitHub Actions", tokens: new Set([]), phrases: ["github actions"] },
    { name: "Selenium", tokens: new Set(["selenium"]), phrases: ["selenium"] },
    { name: "Playwright", tokens: new Set(["playwright"]), phrases: ["playwright"] },
    { name: "Puppeteer", tokens: new Set(["puppeteer"]), phrases: ["puppeteer"] },
    { name: "Flutter", tokens: new Set(["flutter"]), phrases: ["flutter"] },
    { name: "React Native", tokens: new Set(["expo"]), phrases: ["react native"] },
    { name: "Chrome Extensions", tokens: new Set([]), phrases: ["chrome extension", "chrome/edge extension", "browser extension"] },
    { name: "Zalo Mini App", tokens: new Set(["zalo", "zalo-mini-app", "zmp-sdk"]), phrases: ["zalo", "zalo mini app", "zmp sdk"] },
  ];

  function localCleanText(value, maxLen) {
    if (Sanitize && typeof Sanitize.cleanText === "function") {
      return Sanitize.cleanText(value, maxLen);
    }
    if (value === null || value === undefined) {
      return "";
    }
    const text = String(value)
      .replace(/[\u0000-\u001f\u007f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (
      typeof maxLen === "number" &&
      Number.isFinite(maxLen) &&
      maxLen > 0 &&
      text.length > maxLen
    ) {
      return text.slice(0, Math.max(1, Math.floor(maxLen) - 1)) + "…";
    }
    return text;
  }

  function localSafeHttpUrl(rawUrl) {
    if (Sanitize && typeof Sanitize.safeHttpUrl === "function") {
      return Sanitize.safeHttpUrl(rawUrl);
    }
    if (typeof rawUrl !== "string") {
      return "";
    }
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      return "";
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:"
        ? parsed.href
        : "";
    } catch {
      return "";
    }
  }

  function stripMarkdownAndUrls(rawText) {
    return String(rawText || "")
      .slice(0, 8000)
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/https?:\/\/\S+/gi, " ");
  }

  function foldAscii(str) {
    return String(str || "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function toNonNegativeCount(value, fallback) {
    if (value === null || value === undefined || value === "") {
      return fallback;
    }
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return fallback;
    }
    return Math.max(0, num);
  }

  function extractSignals(text, options) {
    const opts = options && typeof options === "object" ? options : {};
    let cleaned = localCleanText(text);
    if (opts.isReadme) {
      cleaned = localCleanText(stripMarkdownAndUrls(cleaned));
    }
    if (!cleaned || cleaned === "-" || /^n\/a$/i.test(cleaned)) {
      return {
        symbolTokens: new Set(),
        splitTokens: new Set(),
        paddedPhrase: " ",
      };
    }

    const folded = foldAscii(cleaned);
    const lowerFolded = folded.toLowerCase();

    const symbolTokens = new Set(
      lowerFolded
        .split(/[\s,;()\[\]{}"'`|<>!?\\]+/)
        .map((t) => {
          const strippedLead = t.replace(/^[/:+-]+/, "");
          if (/^(?:c|g)\+\+[.:/-]*$/i.test(strippedLead)) {
            return strippedLead.replace(/[.:/-]+$/, "");
          }
          return strippedLead.replace(/[.:/+-]+$/g, "");
        })
        .filter(Boolean)
    );

    const camelSplit = folded
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .toLowerCase();

    const alphanumericNorm = camelSplit.replace(/[^a-z0-9]+/g, " ").trim();
    const splitTokens = new Set(
      alphanumericNorm ? alphanumericNorm.split(/\s+/) : []
    );
    for (const sym of symbolTokens) {
      if (/[#+.\/]/.test(sym)) {
        splitTokens.add(sym);
      }
    }

    const phraseNorm = lowerFolded
      .replace(/[^a-z0-9.+/#]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const paddedPhrase = phraseNorm ? ` ${phraseNorm} ` : " ";

    return { symbolTokens, splitTokens, paddedPhrase };
  }

  function countRuleMatches(signals, rule, hasBedrockAiContext) {
    if (!signals) {
      return 0;
    }
    const matched = new Set();

    for (const tok of rule.tokens) {
      if (
        rule.domain === "Web / Frontend" &&
        tok === "react" &&
        signals.paddedPhrase.includes(" react native ") &&
        !hasStandaloneReactSignal(signals.paddedPhrase, signals.symbolTokens)
      ) {
        continue;
      }
      if (signals.splitTokens.has(tok) || signals.symbolTokens.has(tok)) {
        matched.add(`t:${tok}`);
      }
    }

    if (
      rule.domain === "AI / ML & Data" &&
      hasBedrockAiContext &&
      (signals.splitTokens.has("bedrock") || signals.symbolTokens.has("bedrock"))
    ) {
      matched.add("t:bedrock");
    }

    for (const phrase of rule.phrases) {
      const normalizedPhrase = foldAscii(phrase).toLowerCase().trim();
      if (
        normalizedPhrase &&
        signals.paddedPhrase.includes(` ${normalizedPhrase} `)
      ) {
        matched.add(`p:${normalizedPhrase}`);
      }
    }

    return matched.size;
  }

  function normalizeTopics(rawTopics) {
    if (!Array.isArray(rawTopics)) {
      return [];
    }
    const out = [];
    const seen = new Set();
    for (const topic of rawTopics) {
      const cleaned = localCleanText(topic).toLowerCase();
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
    return out;
  }

  function countTopicMatches(topics, rule, hasBedrockAiContext) {
    let hits = 0;
    for (const topic of topics) {
      if (topic === "react-native" && rule.domain === "Web / Frontend") {
        continue;
      }
      if (
        rule.domain === "AI / ML & Data" &&
        hasBedrockAiContext &&
        topic === "bedrock"
      ) {
        hits += 1;
        continue;
      }
      if (rule.topics.has(topic) || rule.tokens.has(topic)) {
        hits += 1;
        continue;
      }
      const parts = topic.split(/[-_\s]+/).filter(Boolean);
      if (parts.some((p) => rule.tokens.has(p))) {
        hits += 1;
      }
    }
    return hits;
  }

  function detectTechStack(topics, nameSig, descSig, readmeSig, languageLower) {
    const matched = [];
    const combinedTokens = new Set([
      ...topics,
      ...nameSig.splitTokens,
      ...nameSig.symbolTokens,
      ...descSig.splitTokens,
      ...descSig.symbolTokens,
      ...readmeSig.splitTokens,
      ...readmeSig.symbolTokens,
    ]);
    if (languageLower) {
      combinedTokens.add(languageLower);
    }

    const paddedChunks = [
      topics.length
        ? ` ${topics.map((t) => foldAscii(t).replace(/-/g, " ")).join(" ")} `
        : " ",
      nameSig.paddedPhrase,
      descSig.paddedPhrase,
      readmeSig.paddedPhrase,
      languageLower ? ` ${languageLower} ` : " ",
    ];

    for (const rule of TECH_STACK_RULES) {
      let found = false;
      for (const tok of rule.tokens) {
        if (combinedTokens.has(tok)) {
          found = true;
          break;
        }
      }
      if (!found && rule.phrases && rule.phrases.length > 0) {
        for (const phrase of rule.phrases) {
          const normPhrase = foldAscii(phrase).toLowerCase().trim();
          if (
            normPhrase &&
            paddedChunks.some((chunk) => chunk.includes(` ${normPhrase} `))
          ) {
            found = true;
            break;
          }
        }
      }
      if (!found && typeof rule.customMatch === "function") {
        found = Boolean(rule.customMatch(combinedTokens, paddedChunks));
      }
      if (found) {
        matched.push(rule.name);
      }
    }

    return matched;
  }

  function categorizeRepo(repo, readmeText) {
    const safeRepo = repo && typeof repo === "object" ? repo : {};
    const effectiveReadme =
      typeof readmeText === "string"
        ? readmeText
        : typeof safeRepo.readmeText === "string"
        ? safeRepo.readmeText
        : "";

    const topics = normalizeTopics(safeRepo.topics);
    const nameStr = localCleanText(safeRepo.name);
    const descStr = localCleanText(safeRepo.description);
    const languageStr = localCleanText(safeRepo.language);
    const languageLower = languageStr.toLowerCase();

    const nameSig = extractSignals(nameStr);
    const descSig = extractSignals(descStr);
    const readmeSig = extractSignals(effectiveReadme, { isReadme: true });

    const techStack = detectTechStack(
      topics,
      nameSig,
      descSig,
      readmeSig,
      languageLower
    );

    const ownerLogin =
      safeRepo.owner && typeof safeRepo.owner.login === "string"
        ? safeRepo.owner.login.toLowerCase()
        : "";
    const isProfileRepo =
      Boolean(ownerLogin) && nameStr.toLowerCase() === ownerLogin;

    const allRepoTokens = new Set([
      ...topics,
      ...nameSig.splitTokens,
      ...nameSig.symbolTokens,
      ...descSig.splitTokens,
      ...descSig.symbolTokens,
      ...readmeSig.splitTokens,
      ...readmeSig.symbolTokens,
    ]);
    const hasBedrockAiContext =
      allRepoTokens.has("bedrock") &&
      !allRepoTokens.has("minecraft") &&
      hasAnyToken(allRepoTokens, AWS_AI_CONTEXT_TOKENS);

    const scores = new Map();
    const channelHitsByDomain = new Map();

    for (const rule of DOMAIN_RULES) {
      let score = 0;
      const channels = new Set();

      const topicHits = countTopicMatches(topics, rule, hasBedrockAiContext);
      if (topicHits > 0) {
        score += Math.min(10, 5.0 + Math.max(0, topicHits - 1) * 2.5);
        channels.add("topics");
      }

      const nameHits = countRuleMatches(nameSig, rule, hasBedrockAiContext);
      if (nameHits > 0) {
        score += Math.min(7, nameHits * 3.5);
        channels.add("name");
      }

      const descHits = countRuleMatches(descSig, rule, hasBedrockAiContext);
      if (descHits > 0) {
        score += Math.min(6, descHits * 3.0);
        channels.add("description");
      }

      const readmeHits = countRuleMatches(readmeSig, rule, hasBedrockAiContext);
      if (readmeHits > 0) {
        score += Math.min(5, readmeHits * 2.0);
        channels.add("readme");
      }

      const langPrior =
        languageLower && Object.prototype.hasOwnProperty.call(rule.languages, languageLower)
          ? rule.languages[languageLower]
          : 0;
      if (langPrior > 0) {
        score += langPrior;
        channels.add("language");
      }

      if (score > 0) {
        scores.set(rule.domain, score);
        channelHitsByDomain.set(rule.domain, channels);
      }
    }

    if (
      isProfileRepo &&
      (topics.includes("config") ||
        topics.includes("github-config") ||
        scores.size === 0)
    ) {
      const nonOtherStrong = Array.from(scores.entries()).some(
        ([, val]) => val >= 4.0
      );
      if (!nonOtherStrong) {
        return {
          domain: "Other",
          secondaryDomains: [],
          techStack,
          confidence: 0.25,
        };
      }
    }

    if (scores.size === 0) {
      return {
        domain: "Other",
        secondaryDomains: [],
        techStack,
        confidence: 0.15,
      };
    }

    const ranked = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]);
    const [topDomain, topScore] = ranked[0];

    const secondaryDomains = ranked
      .slice(1)
      .filter(
        ([, score]) => score >= Math.max(2.8, Math.min(6.0, topScore * 0.35))
      )
      .slice(0, 2)
      .map(([dom]) => dom);

    const topChannels = channelHitsByDomain.get(topDomain) || new Set();
    let confidence =
      Math.min(0.75, topScore / 10) + 0.08 * topChannels.size;
    if (topChannels.size === 1 && topChannels.has("language")) {
      confidence = Math.min(confidence, 0.45);
    }
    confidence = Math.max(0.15, Math.min(0.99, confidence));
    confidence = Number(confidence.toFixed(2));

    return {
      domain: topDomain,
      secondaryDomains,
      techStack,
      confidence,
    };
  }

  function resolveNowMs(options) {
    if (options && options.now !== undefined && options.now !== null) {
      if (options.now instanceof Date) {
        const ms = options.now.getTime();
        if (Number.isFinite(ms)) {
          return ms;
        }
      } else if (typeof options.now === "number" && Number.isFinite(options.now)) {
        return options.now;
      } else {
        const parsed = Date.parse(String(options.now));
        if (Number.isFinite(parsed)) {
          return parsed;
        }
      }
    }
    return Date.now();
  }

  function computeActivityLevel(repo, nowMs) {
    if (repo && repo.archived) {
      return "archived";
    }
    const rawDate = (repo && (repo.pushed_at || repo.updated_at)) || null;
    if (!rawDate) {
      return "dormant";
    }
    const dateMs = Date.parse(rawDate);
    if (!Number.isFinite(dateMs)) {
      return "dormant";
    }
    const days = (nowMs - dateMs) / 86400000;
    if (days <= 90) {
      return "active";
    }
    if (days <= 365) {
      return "recent";
    }
    return "dormant";
  }

  function clampScore(val) {
    return Math.max(0, Math.min(100, Math.round(val)));
  }

  function extractReadmeHeadings(readmeText) {
    if (typeof readmeText !== "string" || !readmeText.trim()) {
      return [];
    }
    const headings = [];
    const lines = readmeText.split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s{0,3}#{1,3}\s+(.+)$/);
      if (m) {
        const clean = localCleanText(m[1], 80);
        if (clean) {
          headings.push(clean);
        }
      }
      if (headings.length >= 6) {
        break;
      }
    }
    return headings;
  }

  function analyzeRepoCapabilities(repo, readmeText, options) {
    const safeRepo = repo && typeof repo === "object" ? repo : {};
    const safeOptions = options && typeof options === "object" ? options : {};
    const effectiveReadme =
      typeof readmeText === "string"
        ? readmeText
        : typeof safeRepo.readmeText === "string"
        ? safeRepo.readmeText
        : "";

    const classification = categorizeRepo(safeRepo, effectiveReadme);
    const nowMs = resolveNowMs(safeOptions);
    const activityLevel = computeActivityLevel(safeRepo, nowMs);

    const name = localCleanText(safeRepo.name) || "unnamed-repo";
    const fullName = localCleanText(safeRepo.full_name) || name;
    const rawDesc = localCleanText(safeRepo.description);
    const meaningfulDesc =
      rawDesc && rawDesc !== "-" && !/^n\/a$/i.test(rawDesc) ? rawDesc : "";
    const language = localCleanText(safeRepo.language) || null;
    const topics = normalizeTopics(safeRepo.topics);

    const stars = toNonNegativeCount(safeRepo.stargazers_count, 0);
    const forks = toNonNegativeCount(safeRepo.forks_count, 0);
    const openIssues = toNonNegativeCount(safeRepo.open_issues_count, 0);
    const size = toNonNegativeCount(safeRepo.size, 0);
    const watchers =
      safeRepo.watchers_count !== undefined &&
      safeRepo.watchers_count !== null &&
      safeRepo.watchers_count !== ""
        ? toNonNegativeCount(safeRepo.watchers_count, 0)
        : stars;
    const isFork = Boolean(safeRepo.fork);
    const isOriginal = !isFork;
    const archived = Boolean(safeRepo.archived);
    const isTemplate = Boolean(safeRepo.is_template);
    const hasPages = Boolean(safeRepo.has_pages);
    const htmlUrl = localSafeHttpUrl(safeRepo.html_url);
    const homepage = localSafeHttpUrl(safeRepo.homepage);

    const licenseSpdx =
      safeRepo.license && typeof safeRepo.license.spdx_id === "string"
        ? localCleanText(safeRepo.license.spdx_id)
        : "";
    const hasValidLicense =
      Boolean(licenseSpdx) && licenseSpdx.toUpperCase() !== "NOASSERTION";

    const normalizedLicense =
      safeRepo.license && typeof safeRepo.license === "object"
        ? {
            key: localCleanText(safeRepo.license.key),
            name: localCleanText(safeRepo.license.name),
            spdx_id: licenseSpdx,
          }
        : null;

    const hasReadme = effectiveReadme.trim().length > 0;
    const hasSubstantialReadme = effectiveReadme.trim().length >= 200;
    const hasUsageReadme = /(install|setup|usage|getting started|quickstart|cài đặt|hướng dẫn sử dụng)/i.test(
      effectiveReadme
    );
    const hasDemo = hasPages || Boolean(homepage);
    const isSparseMetadata =
      !meaningfulDesc && topics.length === 0 && !hasReadme;

    const capabilities = [];
    if (meaningfulDesc) {
      capabilities.push(localCleanText(meaningfulDesc, 140));
    }
    if (classification.techStack.length > 0) {
      capabilities.push(
        `Công nghệ sử dụng: ${classification.techStack.slice(0, 4).join(", ")}`
      );
    } else if (language) {
      capabilities.push(
        `Xây dựng bằng ${language} (${classification.domain})`
      );
    }
    if (hasDemo) {
      capabilities.push(
        hasPages
          ? "Có bản chạy trực tiếp trên GitHub Pages / demo công khai"
          : "Có trang giới thiệu hoặc bản demo đi kèm"
      );
    }
    if (isTemplate) {
      capabilities.push("Đóng vai trò template khởi tạo nhanh cho dự án mới");
    }
    if (hasReadme && capabilities.length < 4) {
      const headings = extractReadmeHeadings(effectiveReadme);
      if (headings.length > 0) {
        capabilities.push(`Tài liệu README gồm: ${headings.slice(0, 3).join(" · ")}`);
      } else {
        capabilities.push("Có tài liệu README hướng dẫn trong repository");
      }
    }
    if (capabilities.length === 0) {
      capabilities.push(
        isFork
          ? "Bản fork từ dự án cộng đồng với metadata tối giản"
          : `Mã nguồn thuộc mảng ${classification.domain} (metadata tối giản)`
      );
    }

    const strengths = [];
    if (isOriginal) {
      strengths.push({
        id: "original",
        label: "Mã nguồn tự viết",
        detail: "Repository gốc do tác giả trực tiếp khởi tạo và phát triển.",
        tone: "positive",
      });
    } else {
      strengths.push({
        id: "forked",
        label: "Bản Fork",
        detail: "Được fork từ dự án khác để tham khảo hoặc tùy biến.",
        tone: "info",
      });
    }

    if (stars >= 10 || forks >= 3) {
      strengths.push({
        id: "traction",
        label: "Thu hút cộng đồng",
        detail: `${stars} sao và ${forks} lượt fork từ người dùng GitHub.`,
        tone: "positive",
      });
    } else if (stars >= 1) {
      strengths.push({
        id: "community-interest",
        label: "Có người quan tâm",
        detail: `Nhận được ${stars} sao đánh giá trên GitHub.`,
        tone: "info",
      });
    }

    if (activityLevel === "active") {
      strengths.push({
        id: "maintained",
        label: "Cập nhật gần đây",
        detail: "Có hoạt động đẩy code trong vòng 90 ngày gần nhất.",
        tone: "positive",
      });
    }

    if (hasSubstantialReadme || (meaningfulDesc.length >= 30 && topics.length >= 1)) {
      strengths.push({
        id: "documented",
        label: "Tài liệu rõ ràng",
        detail: "Có mô tả/README giúp nhanh chóng nắm bắt cấu trúc và mục tiêu.",
        tone: "positive",
      });
    }

    if (hasDemo) {
      strengths.push({
        id: "demo",
        label: "Có Demo / Pages",
        detail: "Có thể trải nghiệm hoặc kiểm tra trực tiếp qua liên kết công khai.",
        tone: "positive",
      });
    }

    if (hasValidLicense) {
      strengths.push({
        id: "licensed",
        label: `Giấy phép ${licenseSpdx}`,
        detail: "Có giấy phép mã nguồn mở rõ ràng cho việc sử dụng và fork lại.",
        tone: "info",
      });
    }

    if (isTemplate) {
      strengths.push({
        id: "template",
        label: "Repo Template",
        detail: "Hỗ trợ tạo repository mới nhanh từ cấu trúc mẫu.",
        tone: "positive",
      });
    }

    if (archived) {
      strengths.push({
        id: "archived",
        label: "Đã lưu trữ",
        detail: "Repository ở trạng thái chỉ đọc (archived), không còn bảo trì.",
        tone: "warning",
      });
    }

    if (isSparseMetadata) {
      strengths.push({
        id: "sparse-metadata",
        label: "Thiếu mô tả / metadata",
        detail: "Chưa có description, topics hoặc README để đánh giá chi tiết.",
        tone: "warning",
      });
    }

    // Need scoring (0..100) + human-readable reasons
    const learningReasons = [];
    let learningScore = 25;
    if (classification.domain === "Learning / Docs") {
      learningScore += 28;
      learningReasons.push("Thuộc mảng học tập / tài liệu chuyên môn");
    }
    if (isOriginal) {
      learningScore += 14;
      learningReasons.push("Mã nguồn gốc dễ theo dõi cách tác giả tổ chức");
    }
    if (hasSubstantialReadme) {
      learningScore += 20;
      learningReasons.push("Có README chi tiết để đọc hiểu");
    } else if (meaningfulDesc) {
      learningScore += 10;
      learningReasons.push("Có mô tả ngắn gọn về mục đích dự án");
    }
    if (topics.length > 0 || classification.techStack.length > 0) {
      learningScore += 10;
      learningReasons.push("Gắn chủ đề/công nghệ rõ ràng để đối chiếu");
    }
    if (language) {
      learningScore += 6;
    }
    if (stars >= 5) {
      learningScore += Math.min(12, Math.round(Math.log10(1 + stars) * 8));
      learningReasons.push(`Được cộng đồng đánh giá (${stars}★)`);
    }
    if (isSparseMetadata) {
      learningScore -= 18;
      learningReasons.push("Thiếu mô tả và tài liệu hướng dẫn");
    }
    if (learningReasons.length === 0) {
      learningReasons.push("Có thể tham khảo trực tiếp cấu trúc mã nguồn");
    }

    const useReasons = [];
    let useScore = 20;
    const hasRunnableStack = classification.techStack.some((t) =>
      [
        "Docker",
        "Chrome Extensions",
        "Zalo Mini App",
        "FastAPI",
        "Django",
        "Flask",
        "Next.js",
        "React",
        "Vue",
        "Playwright",
        "Selenium",
      ].includes(t)
    );
    if (hasDemo) {
      useScore += 28;
      useReasons.push("Có bản chạy trực tiếp hoặc demo công khai");
    }
    if (hasUsageReadme) {
      useScore += 18;
      useReasons.push("README có hướng dẫn cài đặt / sử dụng");
    }
    if (
      hasRunnableStack ||
      classification.domain === "CLI / Tooling" ||
      classification.domain === "Bot / Automation"
    ) {
      useScore += 16;
      useReasons.push("Là công cụ hoặc ứng dụng có thể triển khai dùng ngay");
    }
    if (activityLevel === "active") {
      useScore += 14;
      useReasons.push("Vẫn đang được cập nhật gần đây");
    } else if (activityLevel === "recent") {
      useScore += 8;
    }
    if (hasValidLicense) {
      useScore += 8;
      useReasons.push(`Có giấy phép ${licenseSpdx} rõ ràng`);
    }
    if (stars >= 5) {
      useScore += Math.min(10, Math.round(Math.log10(1 + stars) * 6));
    }
    if (classification.domain === "Learning / Docs") {
      useScore -= 15;
      useReasons.push("Thiên về học tập/ví dụ hơn là sản phẩm hoàn chỉnh");
    }
    if (archived) {
      useScore -= 25;
      useReasons.push("Đã lưu trữ (archived), có thể không còn tương thích mới");
    }
    if (isSparseMetadata) {
      useScore -= 10;
    }
    if (useReasons.length === 0) {
      useReasons.push("Có thể clone về chạy thử theo cấu trúc repo");
    }

    const forkReasons = [];
    let forkScore = 22;
    if (isOriginal) {
      forkScore += 24;
      forkReasons.push("Là mã nguồn gốc thuận tiện để fork và phát triển tiếp");
    } else {
      forkScore -= 12;
      forkReasons.push("Đây là bản fork sẵn, nên cân nhắc fork từ repo gốc");
    }
    if (hasValidLicense) {
      forkScore += 18;
      forkReasons.push(`Giấy phép ${licenseSpdx} cho phép tái sử dụng và mở rộng`);
    }
    if (isTemplate) {
      forkScore += 18;
      forkReasons.push("Được đánh dấu là template sẵn sàng nhân bản");
    }
    if (openIssues > 0) {
      forkScore += 8;
      forkReasons.push(`Có ${openIssues} issue gợi ý hướng cải tiến`);
    }
    if (size > 0) {
      forkScore += 8;
    } else {
      forkScore -= 15;
      forkReasons.push("Dung lượng repo bằng 0, chưa có nhiều mã nguồn");
    }
    if (activityLevel === "active" || activityLevel === "recent") {
      forkScore += 8;
      forkReasons.push("Cơ sở mã còn mới, dễ tiếp quản và tùy biến");
    }
    if (archived) {
      forkScore -= 20;
      forkReasons.push("Repo đã lưu trữ, phù hợp fork tự bảo trì riêng");
    }
    if (forkReasons.length === 0) {
      forkReasons.push("Có thể fork để thử nghiệm hoặc chỉnh sửa theo nhu cầu");
    }

    const contributeReasons = [];
    let contributeScore = 15;
    if (isOriginal && !archived) {
      contributeScore += 25;
      contributeReasons.push("Dự án gốc đang mở, phù hợp gửi Pull Request");
    }
    if (openIssues > 0) {
      contributeScore += Math.min(20, 10 + openIssues * 2);
      contributeReasons.push(`Đang có ${openIssues} open issues cần xử lý`);
    }
    if (activityLevel === "active") {
      contributeScore += 20;
      contributeReasons.push("Tác giả/nhóm bảo trì hoạt động tích cực (≤90 ngày)");
    } else if (activityLevel === "recent") {
      contributeScore += 10;
    }
    if (stars >= 5 || forks >= 2) {
      contributeScore += Math.min(15, Math.round(Math.log10(1 + stars + forks) * 10));
      contributeReasons.push("Đã có cộng đồng theo dõi và đóng góp");
    }
    if (hasValidLicense) {
      contributeScore += 10;
    }
    if (isFork) {
      contributeScore -= 20;
      contributeReasons.push("Là bản fork nên ít phù hợp đóng góp trực tiếp");
    }
    if (archived) {
      contributeScore -= 30;
      contributeReasons.push("Đã lưu trữ (archived), không tiếp nhận đóng góp mới");
    }
    if (contributeReasons.length === 0) {
      contributeReasons.push("Có thể mở issue trao đổi hoặc đề xuất cải tiến");
    }

    const needScores = {
      learning: clampScore(learningScore),
      use: clampScore(useScore),
      fork: clampScore(forkScore),
      contribute: clampScore(contributeScore),
    };

    const needReasons = {
      learning: learningReasons,
      use: useReasons,
      fork: forkReasons,
      contribute: contributeReasons,
    };

    return {
      id: safeRepo.id ?? null,
      name,
      full_name: fullName,
      html_url: htmlUrl,
      description: rawDesc,
      language,
      topics,
      stargazers_count: stars,
      forks_count: forks,
      open_issues_count: openIssues,
      watchers_count: watchers,
      fork: isFork,
      archived,
      is_template: isTemplate,
      has_pages: hasPages,
      homepage,
      license: normalizedLicense,
      created_at: localCleanText(safeRepo.created_at) || null,
      updated_at: localCleanText(safeRepo.updated_at) || null,
      pushed_at: localCleanText(safeRepo.pushed_at) || null,
      size,
      default_branch: localCleanText(safeRepo.default_branch) || "main",
      owner:
        safeRepo.owner && typeof safeRepo.owner === "object"
          ? {
              login: localCleanText(safeRepo.owner.login),
              avatar_url: localSafeHttpUrl(safeRepo.owner.avatar_url),
              html_url: localSafeHttpUrl(safeRepo.owner.html_url),
            }
          : null,
      domain: classification.domain,
      secondaryDomains: classification.secondaryDomains,
      techStack: classification.techStack,
      confidence: classification.confidence,
      isOriginal,
      activityLevel,
      capabilities: capabilities.slice(0, 5),
      strengths,
      needScores,
      needReasons,
    };
  }

  function sanitizeBio(rawBio, username) {
    const cleaned = localCleanText(rawBio);
    if (!cleaned) {
      return "";
    }
    if (username) {
      const escaped = username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const selfUrlRe = new RegExp(
        `^https?:\\/\\/github\\.com\\/${escaped}\\/?$`,
        "i"
      );
      if (selfUrlRe.test(cleaned)) {
        return "";
      }
    }
    return cleaned;
  }

  function synthesizeUserProfile(profile, analyzedRepos) {
    const safeProfile = profile && typeof profile === "object" ? profile : {};
    const repos = Array.isArray(analyzedRepos) ? analyzedRepos : [];

    const username =
      localCleanText(safeProfile.login) ||
      (repos[0] && repos[0].owner && localCleanText(repos[0].owner.login)) ||
      "unknown";
    const displayName = localCleanText(safeProfile.name) || username;
    const accountType = localCleanText(safeProfile.type) || "User";
    const isOrg = accountType.toLowerCase() === "organization";
    const bio = sanitizeBio(safeProfile.bio, username);

    const totalRepos = repos.length;
    let originalRepos = 0;
    let forkRepos = 0;
    let archivedRepos = 0;
    let totalStars = 0;
    let totalForks = 0;
    let activeRepos90d = 0;

    for (const r of repos) {
      if (r.isOriginal !== false && !r.fork) {
        originalRepos += 1;
      } else {
        forkRepos += 1;
      }
      if (r.archived) {
        archivedRepos += 1;
      }
      if (r.activityLevel === "active") {
        activeRepos90d += 1;
      }
      totalStars += toNonNegativeCount(r.stargazers_count, 0);
      totalForks += toNonNegativeCount(r.forks_count, 0);
    }

    const stats = {
      totalRepos,
      originalRepos,
      forkRepos,
      archivedRepos,
      totalStars,
      totalForks,
      activeRepos90d,
    };

    if (totalRepos === 0) {
      return {
        username,
        displayName,
        accountType,
        bio,
        archetype: isOrg
          ? "Tổ chức chưa có repository công khai"
          : "Tài khoản chưa có repository công khai",
        summary: `${displayName} (${username}) hiện chưa có repository công khai nào trên GitHub để tổng hợp chuyên môn và điểm mạnh.`,
        primaryDomains: [],
        topTechStack: [],
        topLanguages: [],
        stats,
        strengths: ["Chưa có repository công khai để đánh giá chuyên sâu"],
        flagshipRepos: [],
      };
    }

    const domainCounts = new Map();
    const domainWeights = new Map();
    const techCounts = new Map();
    const techWeights = new Map();
    const langCounts = new Map();
    const langWeights = new Map();

    const hasOtherReposThanProfileReadme = repos.some(
      (r) => String(r.name || "").toLowerCase() !== username.toLowerCase()
    );

    for (const r of repos) {
      const stars = toNonNegativeCount(r.stargazers_count, 0);
      const forks = toNonNegativeCount(r.forks_count, 0);
      const isOrig = r.isOriginal !== false && !r.fork;
      let weight;
      if (isOrig && !r.archived) {
        weight =
          1.0 +
          Math.min(1.5, Math.log10(1 + stars + forks * 2) * 0.5) +
          (r.activityLevel === "active" ? 0.25 : 0);
      } else if (isOrig && r.archived) {
        weight = 0.6 + Math.min(0.8, Math.log10(1 + stars) * 0.3);
      } else if (!isOrig && !r.archived) {
        weight = 0.25 + Math.min(0.35, Math.log10(1 + stars) * 0.15);
      } else {
        weight = 0.1;
      }

      const isSelfProfileRepo =
        hasOtherReposThanProfileReadme &&
        String(r.name || "").toLowerCase() === username.toLowerCase();

      const dom = r.domain || "Other";
      if (!isSelfProfileRepo) {
        domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
        domainWeights.set(dom, (domainWeights.get(dom) || 0) + weight);
      }

      if (Array.isArray(r.techStack)) {
        for (const tech of r.techStack) {
          techCounts.set(tech, (techCounts.get(tech) || 0) + 1);
          techWeights.set(tech, (techWeights.get(tech) || 0) + weight);
        }
      }

      if (r.language) {
        langCounts.set(r.language, (langCounts.get(r.language) || 0) + 1);
        langWeights.set(r.language, (langWeights.get(r.language) || 0) + weight);
      }
    }

    const nonOtherDomains = Array.from(domainCounts.keys()).filter(
      (d) => d !== "Other"
    );
    const domainPool =
      nonOtherDomains.length > 0
        ? nonOtherDomains
        : Array.from(domainCounts.keys());

    const primaryDomains = domainPool
      .map((domain) => {
        const count = domainCounts.get(domain) || 0;
        const w = domainWeights.get(domain) || 0;
        return {
          domain,
          count,
          share: Number((count / totalRepos).toFixed(2)),
          _w: w,
        };
      })
      .sort((a, b) => b._w - a._w || b.count - a.count || a.domain.localeCompare(b.domain))
      .slice(0, 5)
      .map(({ domain, count, share }) => ({ domain, count, share }));

    const topTechStack = Array.from(techCounts.keys())
      .map((name) => ({
        name,
        count: techCounts.get(name) || 0,
        _w: techWeights.get(name) || 0,
      }))
      .sort((a, b) => b._w - a._w || b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8)
      .map(({ name, count }) => ({ name, count }));

    const topLanguages = Array.from(langCounts.keys())
      .map((language) => ({
        language,
        count: langCounts.get(language) || 0,
        _w: langWeights.get(language) || 0,
      }))
      .sort((a, b) => b._w - a._w || b.count - a.count || a.language.localeCompare(b.language))
      .slice(0, 6)
      .map(({ language, count }) => ({ language, count }));

    const topDomainName = primaryDomains[0] ? primaryDomains[0].domain : "Other";
    const secondDomainName = primaryDomains[1] ? primaryDomains[1].domain : null;
    const isForkHeavy = forkRepos / totalRepos > 0.65 && originalRepos <= 3;

    let archetype;
    if (isOrg) {
      archetype =
        topDomainName !== "Other"
          ? `Tổ chức phát triển chuyên mảng ${topDomainName}`
          : "Tổ chức mã nguồn mở đa lĩnh vực";
    } else if (isForkHeavy && originalRepos === 0) {
      archetype = "Người sưu tầm & thử nghiệm mã nguồn mở";
    } else if (totalStars >= 100 && originalRepos >= 2) {
      archetype =
        topDomainName !== "Other"
          ? `Tác giả mã nguồn mở nổi bật mảng ${topDomainName}`
          : "Tác giả mã nguồn mở có tầm ảnh hưởng";
    } else if (primaryDomains.length >= 3 && originalRepos >= 5) {
      archetype = `Lập trình viên đa lĩnh vực (${topDomainName}${
        secondDomainName ? ` & ${secondDomainName}` : ""
      })`;
    } else if (topDomainName !== "Other") {
      archetype = `Chuyên gia phát triển ${topDomainName}`;
    } else {
      archetype = "Lập trình viên xây dựng dự án cá nhân";
    }

    const domainDesc =
      primaryDomains.length > 0
        ? primaryDomains
            .slice(0, 2)
            .map((d) => `${d.domain} (${d.count} repo)`)
            .join(", ")
        : "nhiều chủ đề thử nghiệm";
    const langDesc =
      topLanguages.length > 0
        ? topLanguages
            .slice(0, 3)
            .map((l) => l.language)
            .join(", ")
        : "chưa xác định rõ ngôn ngữ";
    const techDesc =
      topTechStack.length > 0
        ? ` cùng các công nghệ ${topTechStack
            .slice(0, 4)
            .map((t) => t.name)
            .join(", ")}`
        : "";

    const originSentence =
      originalRepos === 0
        ? `Toàn bộ ${totalRepos} repository công khai hiện tại là bản fork dùng để tham khảo, lưu trữ hoặc thử nghiệm.`
        : isForkHeavy
        ? `Dù có ${forkRepos}/${totalRepos} repo là bản fork, trọng tâm năng lực thực tế đến từ ${originalRepos} dự án tự viết.`
        : `Sở hữu ${originalRepos}/${totalRepos} repository tự viết, nhận ${totalStars} sao và có ${activeRepos90d} dự án hoạt động trong 90 ngày qua.`;

    const subjectLabel = isOrg ? `Tổ chức ${displayName}` : displayName;
    const summary = `${subjectLabel} tập trung chủ yếu vào ${domainDesc}, sử dụng nổi bật ${langDesc}${techDesc}. ${originSentence}`;

    const profileStrengths = [];
    if (originalRepos >= 3) {
      profileStrengths.push(
        `Chủ động xây dựng ${originalRepos} dự án gốc thay vì chỉ fork lại`
      );
    }
    if (primaryDomains.length >= 2) {
      profileStrengths.push(
        `Chuyên môn đa dạng: ${primaryDomains
          .slice(0, 3)
          .map((d) => d.domain)
          .join(" · ")}`
      );
    } else if (topDomainName !== "Other") {
      profileStrengths.push(`Định hướng chuyên sâu rõ nét về ${topDomainName}`);
    }
    if (totalStars >= 20) {
      profileStrengths.push(
        `Các dự án đạt tổng ${totalStars} sao và ${totalForks} lượt fork từ cộng đồng`
      );
    }
    if (activeRepos90d >= 1) {
      profileStrengths.push(
        `Duy trì nhịp độ cập nhật đều với ${activeRepos90d} repo hoạt động gần đây`
      );
    }
    if (topTechStack.length >= 2) {
      profileStrengths.push(
        `Làm chủ hệ sinh thái ${topTechStack
          .slice(0, 4)
          .map((t) => t.name)
          .join(", ")}`
      );
    }
    if (profileStrengths.length === 0) {
      profileStrengths.push(
        `Có ${totalRepos} repository công khai sẵn sàng để tham khảo`
      );
    }

    const flagshipRepos = repos
      .filter((r) => !(hasOtherReposThanProfileReadme && String(r.name || "").toLowerCase() === username.toLowerCase()))
      .map((r) => {
        const stars = toNonNegativeCount(r.stargazers_count, 0);
        const forks = toNonNegativeCount(r.forks_count, 0);
        const isOrig = r.isOriginal !== false && !r.fork;
        let score = 0;
        if (isOrig) score += 40;
        if (!r.archived) score += 15;
        score += Math.log10(1 + stars * 2 + forks) * 18;
        if (r.activityLevel === "active") score += 10;
        else if (r.activityLevel === "recent") score += 5;
        if (r.description && r.description !== "-") score += 6;
        if (r.has_pages || r.homepage) score += 6;
        return { repo: r, score };
      })
      .sort((a, b) => b.score - a.score || toNonNegativeCount(b.repo.stargazers_count, 0) - toNonNegativeCount(a.repo.stargazers_count, 0))
      .slice(0, 5)
      .map(({ repo: r }) => {
        const safeStars = toNonNegativeCount(r.stargazers_count, 0);
        const reasonParts = [];
        if (r.isOriginal !== false && !r.fork) reasonParts.push("Mã nguồn gốc");
        if (safeStars > 0) reasonParts.push(`${safeStars}★`);
        if (r.has_pages || r.homepage) reasonParts.push("có demo");
        if (r.activityLevel === "active") reasonParts.push("đang cập nhật");
        if (reasonParts.length === 0) reasonParts.push(`đại diện mảng ${r.domain || "Other"}`);
        return {
          name: localCleanText(r.name) || "unnamed-repo",
          html_url: localSafeHttpUrl(r.html_url),
          domain: r.domain || "Other",
          stars: safeStars,
          reason: reasonParts.join(" · "),
        };
      });

    return {
      username,
      displayName,
      accountType,
      bio,
      archetype,
      summary,
      primaryDomains,
      topTechStack,
      topLanguages,
      stats,
      strengths: profileStrengths,
      flagshipRepos,
    };
  }

  function getRepoSortDateMs(repo) {
    const raw = (repo && (repo.pushed_at || repo.updated_at)) || "";
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : 0;
  }

  function getNeedScoreForSort(repo, need) {
    const scores = (repo && repo.needScores) || {};
    if (need && need !== "all" && typeof scores[need] === "number") {
      return scores[need];
    }
    const vals = Object.values(scores).filter((v) => typeof v === "number");
    return vals.length > 0 ? Math.max(...vals) : 0;
  }

  function filterAndSortRepos(analyzedRepos, criteria) {
    const list = Array.isArray(analyzedRepos) ? analyzedRepos : [];
    const safeCriteria =
      criteria && typeof criteria === "object" ? criteria : {};
    const need = safeCriteria.need || "all";
    const domain = safeCriteria.domain || "all";
    const language = safeCriteria.language || "all";
    const origin = safeCriteria.origin || "all";
    const searchRaw = foldAscii(localCleanText(safeCriteria.search)).toLowerCase();
    const searchTerms = searchRaw ? searchRaw.split(/\s+/).filter(Boolean) : [];
    const sortMode =
      safeCriteria.sort || (need !== "all" ? "need" : "updated");

    const filtered = list.filter((r) => {
      if (!r || typeof r !== "object") {
        return false;
      }

      if (origin === "original" && (r.fork || r.isOriginal === false)) {
        return false;
      }
      if (origin === "fork" && !r.fork && r.isOriginal !== false) {
        return false;
      }
      if (origin === "active" && r.activityLevel !== "active") {
        return false;
      }

      if (domain !== "all" && r.domain !== domain) {
        return false;
      }

      if (language !== "all") {
        if (language === "(None)") {
          if (r.language) {
            return false;
          }
        } else if (
          String(r.language || "").toLowerCase() !==
          String(language).toLowerCase()
        ) {
          return false;
        }
      }

      if (need !== "all") {
        const score =
          r.needScores && typeof r.needScores[need] === "number"
            ? r.needScores[need]
            : 0;
        if (score < 35) {
          return false;
        }
        if (need === "contribute" && r.archived) {
          return false;
        }
      }

      if (searchTerms.length > 0) {
        const haystack = foldAscii(
          [
            r.name,
            r.description,
            r.language,
            r.domain,
            ...(Array.isArray(r.topics) ? r.topics : []),
            ...(Array.isArray(r.techStack) ? r.techStack : []),
            ...(Array.isArray(r.capabilities) ? r.capabilities : []),
          ]
            .filter(Boolean)
            .join(" ")
        ).toLowerCase();

        for (const term of searchTerms) {
          if (!haystack.includes(term)) {
            return false;
          }
        }
      }

      return true;
    });

    const sorted = filtered.slice();
    sorted.sort((a, b) => {
      if (sortMode === "need") {
        const diff =
          getNeedScoreForSort(b, need) - getNeedScoreForSort(a, need);
        if (diff !== 0) return diff;
        const starDiff =
          (b.stargazers_count || 0) - (a.stargazers_count || 0);
        if (starDiff !== 0) return starDiff;
        return getRepoSortDateMs(b) - getRepoSortDateMs(a);
      }

      if (sortMode === "stars") {
        const starDiff =
          (b.stargazers_count || 0) - (a.stargazers_count || 0);
        if (starDiff !== 0) return starDiff;
        return (b.forks_count || 0) - (a.forks_count || 0);
      }

      if (sortMode === "forks") {
        const forkDiff = (b.forks_count || 0) - (a.forks_count || 0);
        if (forkDiff !== 0) return forkDiff;
        return (b.stargazers_count || 0) - (a.stargazers_count || 0);
      }

      if (sortMode === "name") {
        return String(a.name || "").localeCompare(String(b.name || ""), undefined, {
          sensitivity: "base",
        });
      }

      // Default: 'updated'
      const dateDiff = getRepoSortDateMs(b) - getRepoSortDateMs(a);
      if (dateDiff !== 0) return dateDiff;
      return (b.stargazers_count || 0) - (a.stargazers_count || 0);
    });

    return sorted;
  }

  return {
    DOMAINS,
    NEEDS,
    NEED_META,
    categorizeRepo,
    analyzeRepoCapabilities,
    synthesizeUserProfile,
    filterAndSortRepos,
  };
});
