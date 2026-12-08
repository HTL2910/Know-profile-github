(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory();
  ns.LangIcons = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const LANG_REGISTRY = {
    javascript: {
      key: "javascript",
      label: "JavaScript",
      color: "#f7df1e",
      colorEnd: "#e5a900",
      border: "#ca8a04",
      fg: "#111827",
      iconType: "js",
    },
    typescript: {
      key: "typescript",
      label: "TypeScript",
      color: "#3178c6",
      colorEnd: "#1d4ed8",
      border: "#60a5fa",
      fg: "#ffffff",
      iconType: "ts",
    },
    python: {
      key: "python",
      label: "Python",
      color: "#3776ab",
      colorEnd: "#ffd43b",
      border: "#60a5fa",
      fg: "#ffffff",
      iconType: "python",
    },
    html: {
      key: "html",
      label: "HTML",
      color: "#e34f26",
      colorEnd: "#b91c1c",
      border: "#fb923c",
      fg: "#ffffff",
      iconType: "html",
    },
    css: {
      key: "css",
      label: "CSS",
      color: "#264de4",
      colorEnd: "#0284c7",
      border: "#38bdf8",
      fg: "#ffffff",
      iconType: "css",
    },
    scss: {
      key: "scss",
      label: "SCSS",
      color: "#cd6799",
      colorEnd: "#9d174d",
      border: "#f472b6",
      fg: "#ffffff",
      iconType: "css",
    },
    sass: {
      key: "sass",
      label: "Sass",
      color: "#cd6799",
      colorEnd: "#9d174d",
      border: "#f472b6",
      fg: "#ffffff",
      iconType: "css",
    },
    "c#": {
      key: "c#",
      label: "C#",
      color: "#68217a",
      colorEnd: "#4c1d95",
      border: "#c084fc",
      fg: "#ffffff",
      iconType: "csharp",
    },
    "c++": {
      key: "c++",
      label: "C++",
      color: "#00599c",
      colorEnd: "#1e3a8a",
      border: "#60a5fa",
      fg: "#ffffff",
      iconType: "cpp",
    },
    c: {
      key: "c",
      label: "C",
      color: "#555599",
      colorEnd: "#312e81",
      border: "#818cf8",
      fg: "#ffffff",
      iconType: "c",
    },
    go: {
      key: "go",
      label: "Go",
      color: "#00add8",
      colorEnd: "#0284c7",
      border: "#67e8f9",
      fg: "#042f2e",
      iconType: "go",
    },
    rust: {
      key: "rust",
      label: "Rust",
      color: "#dea584",
      colorEnd: "#b45309",
      border: "#fbbf24",
      fg: "#1c1917",
      iconType: "rust",
    },
    java: {
      key: "java",
      label: "Java",
      color: "#f89820",
      colorEnd: "#c2410c",
      border: "#fdba74",
      fg: "#ffffff",
      iconType: "java",
    },
    kotlin: {
      key: "kotlin",
      label: "Kotlin",
      color: "#7f52ff",
      colorEnd: "#c026d3",
      border: "#c4b5fd",
      fg: "#ffffff",
      iconType: "kotlin",
    },
    swift: {
      key: "swift",
      label: "Swift",
      color: "#f05138",
      colorEnd: "#c2410c",
      border: "#fca5a5",
      fg: "#ffffff",
      iconType: "swift",
    },
    dart: {
      key: "dart",
      label: "Dart",
      color: "#0175c2",
      colorEnd: "#0e7490",
      border: "#38bdf8",
      fg: "#ffffff",
      iconType: "dart",
    },
    php: {
      key: "php",
      label: "PHP",
      color: "#777bb4",
      colorEnd: "#4338ca",
      border: "#a5b4fc",
      fg: "#ffffff",
      iconType: "brackets",
    },
    ruby: {
      key: "ruby",
      label: "Ruby",
      color: "#cc342d",
      colorEnd: "#881337",
      border: "#fda4af",
      fg: "#ffffff",
      iconType: "ruby",
    },
    shell: {
      key: "shell",
      label: "Shell",
      color: "#4eaa25",
      colorEnd: "#15803d",
      border: "#86efac",
      fg: "#ffffff",
      iconType: "terminal",
    },
    bash: {
      key: "bash",
      label: "Bash",
      color: "#4eaa25",
      colorEnd: "#15803d",
      border: "#86efac",
      fg: "#ffffff",
      iconType: "terminal",
    },
    batchfile: {
      key: "batchfile",
      label: "Batchfile",
      color: "#64748b",
      colorEnd: "#334155",
      border: "#94a3b8",
      fg: "#ffffff",
      iconType: "terminal",
    },
    powershell: {
      key: "powershell",
      label: "PowerShell",
      color: "#012456",
      colorEnd: "#1d4ed8",
      border: "#60a5fa",
      fg: "#ffffff",
      iconType: "terminal",
    },
    "jupyter notebook": {
      key: "jupyter notebook",
      label: "Jupyter Notebook",
      color: "#f37626",
      colorEnd: "#c2410c",
      border: "#fdba74",
      fg: "#ffffff",
      iconType: "jupyter",
    },
    shaderlab: {
      key: "shaderlab",
      label: "ShaderLab",
      color: "#22c55e",
      colorEnd: "#0f766e",
      border: "#5eead4",
      fg: "#ffffff",
      iconType: "cube",
    },
    hlsl: {
      key: "hlsl",
      label: "HLSL",
      color: "#06b6d4",
      colorEnd: "#155e75",
      border: "#67e8f9",
      fg: "#ffffff",
      iconType: "cube",
    },
    glsl: {
      key: "glsl",
      label: "GLSL",
      color: "#14b8a6",
      colorEnd: "#0f766e",
      border: "#5eead4",
      fg: "#ffffff",
      iconType: "cube",
    },
    vue: {
      key: "vue",
      label: "Vue",
      color: "#41b883",
      colorEnd: "#047857",
      border: "#6ee7b7",
      fg: "#062c22",
      iconType: "vue",
    },
    svelte: {
      key: "svelte",
      label: "Svelte",
      color: "#ff3e00",
      colorEnd: "#b91c1c",
      border: "#fca5a5",
      fg: "#ffffff",
      iconType: "bolt",
    },
    astro: {
      key: "astro",
      label: "Astro",
      color: "#ff5d01",
      colorEnd: "#6d28d9",
      border: "#c4b5fd",
      fg: "#ffffff",
      iconType: "bolt",
    },
    sql: {
      key: "sql",
      label: "SQL",
      color: "#0284c7",
      colorEnd: "#0369a1",
      border: "#7dd3fc",
      fg: "#ffffff",
      iconType: "db",
    },
    plpgsql: {
      key: "plpgsql",
      label: "PLpgSQL",
      color: "#336791",
      colorEnd: "#1e3a8a",
      border: "#93c5fd",
      fg: "#ffffff",
      iconType: "db",
    },
    tsql: {
      key: "tsql",
      label: "TSQL",
      color: "#0284c7",
      colorEnd: "#1e40af",
      border: "#7dd3fc",
      fg: "#ffffff",
      iconType: "db",
    },
    dockerfile: {
      key: "dockerfile",
      label: "Dockerfile",
      color: "#2496ed",
      colorEnd: "#1d4ed8",
      border: "#7dd3fc",
      fg: "#ffffff",
      iconType: "docker",
    },
    hcl: {
      key: "hcl",
      label: "HCL",
      color: "#7b42bc",
      colorEnd: "#5b21b6",
      border: "#c4b5fd",
      fg: "#ffffff",
      iconType: "cube",
    },
    lua: {
      key: "lua",
      label: "Lua",
      color: "#000080",
      colorEnd: "#1e40af",
      border: "#93c5fd",
      fg: "#ffffff",
      iconType: "lua",
    },
    r: {
      key: "r",
      label: "R",
      color: "#276dc3",
      colorEnd: "#1e3a8a",
      border: "#93c5fd",
      fg: "#ffffff",
      iconType: "chart",
    },
    scala: {
      key: "scala",
      label: "Scala",
      color: "#dc322f",
      colorEnd: "#991b1b",
      border: "#fca5a5",
      fg: "#ffffff",
      iconType: "stack",
    },
    elixir: {
      key: "elixir",
      label: "Elixir",
      color: "#6e4a7e",
      colorEnd: "#4c1d95",
      border: "#d8b4fe",
      fg: "#ffffff",
      iconType: "ruby",
    },
    zig: {
      key: "zig",
      label: "Zig",
      color: "#f7a41d",
      colorEnd: "#b45309",
      border: "#fde68a",
      fg: "#1c1917",
      iconType: "bolt",
    },
    markdown: {
      key: "markdown",
      label: "Markdown",
      color: "#334155",
      colorEnd: "#1e293b",
      border: "#94a3b8",
      fg: "#f8fafc",
      iconType: "doc",
    },
    mdx: {
      key: "mdx",
      label: "MDX",
      color: "#eab308",
      colorEnd: "#a16207",
      border: "#fde047",
      fg: "#1c1917",
      iconType: "doc",
    },
    tex: {
      key: "tex",
      label: "TeX",
      color: "#3d6117",
      colorEnd: "#14532d",
      border: "#86efac",
      fg: "#ffffff",
      iconType: "doc",
    },
  };

  const ALIASES = {
    js: "javascript",
    jsx: "javascript",
    mjs: "javascript",
    cjs: "javascript",
    ts: "typescript",
    tsx: "typescript",
    py: "python",
    cs: "c#",
    csharp: "c#",
    cpp: "c++",
    cxx: "c++",
    golang: "go",
    rs: "rust",
    kt: "kotlin",
    rb: "ruby",
    sh: "shell",
    zsh: "shell",
    ps1: "powershell",
    ipynb: "jupyter notebook",
    jupyter: "jupyter notebook",
    docker: "dockerfile",
    tf: "hcl",
    terraform: "hcl",
    md: "markdown",
    yml: "markdown",
  };

  const NONE_META = {
    key: "none",
    label: "Không rõ",
    color: "#334155",
    colorEnd: "#1e293b",
    border: "#64748b",
    fg: "#cbd5e1",
    iconType: "code",
  };

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function getLangMeta(langName) {
    const raw = String(langName == null ? "" : langName).trim();
    if (!raw || raw === "(None)" || raw === "-") {
      return { ...NONE_META, rawName: raw || "(None)" };
    }
    const lower = raw.toLowerCase();
    const resolvedKey = ALIASES[lower] || lower;
    const hit = LANG_REGISTRY[resolvedKey];
    if (hit) {
      return { ...hit, label: raw, rawName: raw };
    }
    const hue = hashString(lower) % 360;
    const hueEnd = (hue + 28) % 360;
    return {
      key: lower,
      label: raw,
      rawName: raw,
      color: `hsl(${hue} 72% 48%)`,
      colorEnd: `hsl(${hueEnd} 70% 34%)`,
      border: `hsl(${hue} 80% 68%)`,
      fg: "#ffffff",
      iconType: "brackets",
    };
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs && typeof attrs === "object") {
      Object.entries(attrs).forEach(function (pair) {
        if (pair[1] != null) {
          node.setAttribute(pair[0], String(pair[1]));
        }
      });
    }
    return node;
  }

  function appendEmblemShapes(svg, iconType, fg) {
    const strokeAttrs = {
      fill: "none",
      stroke: fg,
      "stroke-width": 2.1,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    };

    switch (iconType) {
      case "js":
        // Geometric stylized J + S ribbon path
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M10.2 6.5v7.6c0 1.9-1.1 2.9-2.8 2.9-.9 0-1.6-.3-2.1-.9M18.6 8.3c-.6-1.1-1.6-1.7-2.8-1.7-1.6 0-2.6.9-2.6 2.1 0 1.4 1.1 1.9 2.7 2.4 1.8.5 3 1.1 3 2.8 0 1.6-1.3 2.7-3.2 2.7-1.5 0-2.8-.6-3.5-1.7",
          })
        );
        break;

      case "ts":
        // Geometric T + S geometric path
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M5 7h6.4M8.2 7v10M18.7 8.4c-.6-1.1-1.6-1.6-2.7-1.6-1.5 0-2.5.9-2.5 2.1 0 1.3 1 1.8 2.6 2.3 1.7.5 2.9 1.1 2.9 2.8 0 1.6-1.2 2.7-3.1 2.7-1.5 0-2.7-.6-3.4-1.6",
          })
        );
        break;

      case "python":
        // Interlocking geometric twin curves + eyes (no text nodes)
        svg.appendChild(
          svgEl("path", {
            d: "M11.8 4.2c-3.1 0-2.9 1.3-2.9 1.3v1.9h3v.8H7.2c-1.8 0-3 1.2-3 3.1v1.4c0 1.9 1.1 3.1 2.8 3.1h1.3v-2c0-1.6 1.3-2.8 3-2.8h2.9c1.2 0 2.1-.9 2.1-2.1V6.3c0-1.2-1-2.1-4.5-2.1Z",
            fill: "#ffffff",
            opacity: "0.95",
          })
        );
        svg.appendChild(
          svgEl("path", {
            d: "M12.2 19.8c3.1 0 2.9-1.3 2.9-1.3v-1.9h-3v-.8h4.7c1.8 0 3-1.2 3-3.1v-1.4c0-1.9-1.1-3.1-2.8-3.1h-1.3v2c0 1.6-1.3 2.8-3 2.8H9.8c-1.2 0-2.1.9-2.1 2.1v2.6c0 1.2 1 2.1 4.5 2.1Z",
            fill: "#fde047",
            opacity: "0.95",
          })
        );
        svg.appendChild(svgEl("circle", { cx: 10.1, cy: 6.1, r: 0.75, fill: "#1d4ed8" }));
        svg.appendChild(svgEl("circle", { cx: 13.9, cy: 17.9, r: 0.75, fill: "#1d4ed8" }));
        break;

      case "html":
        svg.appendChild(
          svgEl("polygon", {
            points: "5.5,5 18.5,5 17.3,17.2 12,19 6.7,17.2",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.8,
            "stroke-linejoin": "round",
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.8,
            d: "M9.8 10l-1.9 2 1.9 2M14.2 10l1.9 2-1.9 2",
          })
        );
        break;

      case "css":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M8.8 5.5L7.4 18.5M16.2 5.5l-1.4 13M5.5 9.5h13M4.8 14.5h13",
          })
        );
        break;

      case "csharp":
        svg.appendChild(
          svgEl("polygon", {
            points: "12,3.5 19.3,7.7 19.3,16.3 12,20.5 4.7,16.3 4.7,7.7",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.6,
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.75,
            d: "M11.6 9.5a2.9 2.9 0 1 0 0 5M14.5 9.2v5.6M16.8 9.2v5.6M13.3 11h4.6M13.3 13.1h4.6",
          })
        );
        break;

      case "cpp":
        svg.appendChild(
          svgEl("polygon", {
            points: "12,3.5 19.3,7.7 19.3,16.3 12,20.5 4.7,16.3 4.7,7.7",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.6,
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.7,
            d: "M11 9.6a2.8 2.8 0 1 0 0 4.8M13.8 10.2v3.6M12 12h3.6M17.5 10.2v3.6M15.7 12h3.6",
          })
        );
        break;

      case "c":
        svg.appendChild(
          svgEl("polygon", {
            points: "12,3.5 19.3,7.7 19.3,16.3 12,20.5 4.7,16.3 4.7,7.7",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.6,
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M14.6 8.8a3.8 3.8 0 1 0 0 6.4",
          })
        );
        break;

      case "go":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M4.5 9.5h4M5.8 12.2h3.2M4.5 14.9h3.8M17.8 9.2a4 4 0 1 0 1.4 3.4H15",
          })
        );
        break;

      case "rust":
        svg.appendChild(svgEl("circle", { cx: 12, cy: 12, r: 5.2, fill: "none", stroke: fg, "stroke-width": 2.2 }));
        svg.appendChild(svgEl("circle", { cx: 12, cy: 12, r: 2, fill: fg }));
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M12 4.2v2M12 17.8v2M4.2 12h2M17.8 12h2M6.5 6.5l1.4 1.4M16.1 16.1l1.4 1.4M17.5 6.5l-1.4 1.4M7.9 16.1l-1.4 1.4",
          })
        );
        break;

      case "java":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.8,
            d: "M7.5 11.2h8.2v3.3a3.6 3.6 0 0 1-3.6 3.6h-1a3.6 3.6 0 0 1-3.6-3.6v-3.3ZM15.7 11.8h1.8a1.6 1.6 0 0 1 0 3.2h-1.8M6.5 20h11M10 5.5c-.9 1.2.8 2 0 3.2M13.5 5c-.9 1.2.8 2 0 3.2",
          })
        );
        break;

      case "kotlin":
        svg.appendChild(
          svgEl("polygon", {
            points: "5.5,5.5 18.5,5.5 12,12 18.5,18.5 5.5,18.5",
            fill: fg,
            opacity: "0.94",
          })
        );
        break;

      case "swift":
        svg.appendChild(
          svgEl("path", {
            d: "M5 14.5c3.2 2.2 7.2 2.4 10.6.4-2.1-1.9-4.5-4.3-6.7-7.1 2.7 1.8 5.2 3.3 7.5 4.4-.9-2.2-2.2-4.3-4.1-6.2 3.6 2 6.4 5.2 6.8 9.2 1.2 1 1.6 1.8 1.4 2.8-1-.7-2.2-.8-3.3-.2-4.2 2.3-9.3 1-12.2-3.3Z",
            fill: fg,
          })
        );
        break;

      case "dart":
        svg.appendChild(
          svgEl("polygon", {
            points: "6,9.5 11.5,5 18.5,11.5 18.5,17 13,18.5 6,12.5",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.8,
            "stroke-linejoin": "round",
          })
        );
        svg.appendChild(
          svgEl("line", {
            x1: 7.5,
            y1: 11,
            x2: 17.5,
            y2: 14.5,
            stroke: fg,
            "stroke-width": 1.8,
          })
        );
        break;

      case "ruby":
        svg.appendChild(
          svgEl("polygon", {
            points: "7,6.5 17,6.5 19.5,10.5 12,18.5 4.5,10.5",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.8,
            "stroke-linejoin": "round",
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.5,
            d: "M4.8 10.5h14.4M9 6.5l3 12 3-12",
          })
        );
        break;

      case "terminal":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M6.5 8.5l4 3.5-4 3.5M12.5 15.5h5",
          })
        );
        break;

      case "jupyter":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.9,
            d: "M6.2 9.2a6.4 4.2 0 0 1 11.6 0M17.8 14.8a6.4 4.2 0 0 1-11.6 0",
          })
        );
        svg.appendChild(svgEl("circle", { cx: 16.6, cy: 6.1, r: 1.4, fill: fg }));
        svg.appendChild(svgEl("circle", { cx: 7.3, cy: 17.9, r: 1.2, fill: fg }));
        svg.appendChild(svgEl("circle", { cx: 6.2, cy: 6.4, r: 0.9, fill: fg }));
        break;

      case "cube":
        svg.appendChild(
          svgEl("polygon", {
            points: "12,4.5 18.5,8.2 18.5,15.8 12,19.5 5.5,15.8 5.5,8.2",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.7,
            "stroke-linejoin": "round",
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.6,
            d: "M5.5 8.2L12 12l6.5-3.8M12 12v7.5",
          })
        );
        break;

      case "vue":
        svg.appendChild(
          svgEl("polygon", {
            points: "4.5,6.5 19.5,6.5 12,18.8",
            fill: "none",
            stroke: fg,
            "stroke-width": 1.9,
            "stroke-linejoin": "round",
          })
        );
        svg.appendChild(
          svgEl("polygon", {
            points: "8.8,6.5 15.2,6.5 12,12",
            fill: fg,
          })
        );
        break;

      case "bolt":
        svg.appendChild(
          svgEl("polygon", {
            points: "13.2,4.5 6.8,13 11.5,13 10.6,19.5 17.2,11 12.4,11",
            fill: fg,
          })
        );
        break;

      case "db":
        svg.appendChild(
          svgEl("ellipse", {
            cx: 12,
            cy: 7.2,
            rx: 5.5,
            ry: 2.2,
            fill: "none",
            stroke: fg,
            "stroke-width": 1.8,
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.8,
            d: "M6.5 7.2v9.6c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2V7.2M6.5 12c0 1.2 2.5 2.2 5.5 2.2s5.5-1 5.5-2.2",
          })
        );
        break;

      case "docker":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.7,
            d: "M5 13h13.5c-.4 3.3-2.9 5.2-6.8 5.2-3.8 0-6.3-1.8-6.7-5.2ZM7.5 10h2.2v2H7.5zM10.7 10h2.2v2h-2.2zM13.9 10h2.2v2h-2.2zM10.7 7h2.2v2h-2.2z",
          })
        );
        break;

      case "lua":
        svg.appendChild(svgEl("circle", { cx: 11.4, cy: 12.6, r: 5.4, fill: "none", stroke: fg, "stroke-width": 1.9 }));
        svg.appendChild(svgEl("circle", { cx: 17.5, cy: 6.5, r: 1.7, fill: fg }));
        svg.appendChild(svgEl("circle", { cx: 13.4, cy: 10.6, r: 1.3, fill: fg }));
        break;

      case "chart":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M6.5 17.5v-5M12 17.5v-9M17.5 17.5v-12",
          })
        );
        break;

      case "stack":
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.8,
            d: "M6 8l12-2.2M6 12.5l12-2.2M6 17l12-2.2",
          })
        );
        break;

      case "doc":
        svg.appendChild(
          svgEl("rect", {
            x: 6,
            y: 5,
            width: 12,
            height: 14,
            rx: 2,
            fill: "none",
            stroke: fg,
            "stroke-width": 1.7,
          })
        );
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            "stroke-width": 1.6,
            d: "M8.8 9.5h6.4M8.8 12.5h6.4M8.8 15.5h4",
          })
        );
        break;

      case "brackets":
      case "code":
      default:
        svg.appendChild(
          svgEl("path", {
            ...strokeAttrs,
            d: "M9.5 8l-4 4 4 4M14.5 8l4 4-4 4",
          })
        );
        break;
    }
  }

  function createLangAvatar(langName, sizePx) {
    const meta = getLangMeta(langName);
    const size = Number.isFinite(sizePx) && sizePx >= 12 ? Math.round(sizePx) : 22;

    const wrap = document.createElement("span");
    wrap.className = "lang-avatar";
    wrap.setAttribute("aria-hidden", "true");
    wrap.setAttribute("data-lang-key", meta.key);
    wrap.style.setProperty("--lang-size", `${size}px`);
    wrap.style.background = `linear-gradient(135deg, ${meta.color}, ${meta.colorEnd})`;
    wrap.style.borderColor = meta.border;

    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      focusable: "false",
      "aria-hidden": "true",
    });
    appendEmblemShapes(svg, meta.iconType, meta.fg);
    wrap.appendChild(svg);
    return wrap;
  }

  function createLangBadge(langName, options) {
    const opts = options && typeof options === "object" ? options : {};
    const meta = getLangMeta(langName);
    const size = Number.isFinite(opts.size) ? opts.size : 20;
    const tagName = opts.asButton ? "button" : "span";

    const el = document.createElement(tagName);
    if (opts.asButton) {
      el.type = "button";
    }
    el.className = opts.className || "lang-badge";
    el.appendChild(createLangAvatar(langName, size));

    const labelSpan = document.createElement("span");
    labelSpan.className = "lang-badge-label";
    labelSpan.textContent = opts.suffix
      ? `${meta.label}${opts.suffix}`
      : meta.label;
    el.appendChild(labelSpan);

    return el;
  }

  return {
    LANG_REGISTRY,
    getLangMeta,
    createLangAvatar,
    createLangBadge,
  };
});
