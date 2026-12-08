(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory(root, ns.Sanitize, ns.LangIcons);
  ns.ArchMap = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(
  typeof globalThis !== "undefined" ? globalThis : window,
  function (root, Sanitize, LangIcons) {
    "use strict";

    const SVG_NS = "http://www.w3.org/2000/svg";
    const VIEWBOX_W = 1120;
    const VIEWBOX_H = 480;

    function cleanLabel(value, maxLen, fallback) {
      if (Sanitize && typeof Sanitize.cleanText === "function") {
        const cleaned = Sanitize.cleanText(value, maxLen);
        return cleaned || fallback;
      }
      const raw = String(value == null ? "" : value).trim();
      if (!raw) return fallback;
      return maxLen && raw.length > maxLen ? raw.slice(0, maxLen) + "…" : raw;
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

    function selectTopRepos(repos, maxCount) {
      return repos
        .slice()
        .sort(function (a, b) {
          const origA = a.fork ? 0 : 1;
          const origB = b.fork ? 0 : 1;
          if (origB !== origA) return origB - origA;
          const starsDiff = (b.stargazers_count || 0) - (a.stargazers_count || 0);
          if (starsDiff !== 0) return starsDiff;
          const msA = Date.parse(a.pushed_at || a.updated_at || "") || 0;
          const msB = Date.parse(b.pushed_at || b.updated_at || "") || 0;
          return msB - msA;
        })
        .slice(0, maxCount);
    }

    function buildArchModel(profile, repos) {
      const list = Array.isArray(repos)
        ? repos.filter(function (r) {
            return r && typeof r === "object";
          })
        : [];
      const userLabel = cleanLabel(
        (profile &&
          (profile.displayName ||
            profile.name ||
            profile.username ||
            profile.login)) ||
          "GitHub User",
        24,
        "GitHub User"
      );

      const domainCounts = new Map();
      const langCounts = new Map();
      let totalStars = 0;

      list.forEach(function (repo) {
        totalStars += Number(repo.stargazers_count) || 0;
        const dom = cleanLabel(repo.domain, 30, "Other");
        domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
        if (repo.language) {
          const lang = cleanLabel(repo.language, 24, "");
          if (lang) langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
        }
      });

      const domains = Array.from(domainCounts.entries())
        .map(function (pair) {
          return { name: pair[0], count: pair[1] };
        })
        .sort(function (a, b) {
          return b.count - a.count || a.name.localeCompare(b.name);
        })
        .slice(0, 5);

      const languages = Array.from(langCounts.entries())
        .map(function (pair) {
          return { name: pair[0], count: pair[1] };
        })
        .sort(function (a, b) {
          return b.count - a.count || a.name.localeCompare(b.name);
        })
        .slice(0, 5);

      const topRepos = selectTopRepos(list, 6);

      const nodes = [];
      const edges = [];
      const domainIdByName = new Map();
      const langIdByName = new Map();

      nodes.push({
        id: "user",
        layer: 0,
        kind: "user",
        title: userLabel,
        sublabel: `${list.length} repo · ${totalStars} ★`,
        accent: "#38bdf8",
        fill: "#0f2136",
        stroke: "rgba(56, 189, 248, 0.55)",
      });

      domains.forEach(function (d, idx) {
        const id = `domain:${idx}`;
        domainIdByName.set(d.name, id);
        nodes.push({
          id,
          layer: 1,
          kind: "domain",
          title: cleanLabel(d.name, 22, "Other"),
          sublabel: `${d.count} repositories`,
          payload: d.name,
          accent: "#34d399",
          fill: "#0d2320",
          stroke: "rgba(52, 211, 153, 0.48)",
        });
        edges.push({ id: `e-u-${id}`, from: "user", to: id, tone: "domain" });
      });

      languages.forEach(function (l, idx) {
        const id = `lang:${idx}`;
        langIdByName.set(l.name, id);
        const meta =
          LangIcons && typeof LangIcons.getLangMeta === "function"
            ? LangIcons.getLangMeta(l.name)
            : null;
        nodes.push({
          id,
          layer: 2,
          kind: "language",
          title: cleanLabel(l.name, 20, "Lang"),
          sublabel: `${l.count} dự án`,
          payload: l.name,
          accent: (meta && meta.color) || "#fbbf24",
          fill: "#161e2e",
          stroke: (meta && meta.border) || "rgba(251, 191, 36, 0.5)",
        });
      });

      topRepos.forEach(function (repo, idx) {
        const id = `repo:${idx}`;
        const domName = cleanLabel(repo.domain, 30, "Other");
        const langName = repo.language ? cleanLabel(repo.language, 24, "") : "";
        nodes.push({
          id,
          layer: 3,
          kind: "repo",
          title: cleanLabel(repo.name, 22, "repo"),
          sublabel: `${repo.stargazers_count || 0} ★ · ${repo.fork ? "Fork" : "Original"}`,
          payload: repo,
          accent: "#818cf8",
          fill: "#161b2c",
          stroke: "rgba(129, 140, 248, 0.48)",
        });

        const domainId = domainIdByName.get(domName);
        if (domainId) {
          edges.push({ id: `e-${domainId}-${id}`, from: domainId, to: id, tone: "repo" });
        } else {
          edges.push({ id: `e-user-${id}`, from: "user", to: id, tone: "repo" });
        }

        const langId = langName ? langIdByName.get(langName) : null;
        if (langId) {
          edges.push({ id: `e-${langId}-${id}`, from: langId, to: id, tone: "lang" });
        }
      });

      // Connect each top language from its primary domain when no repo edge links it directly
      const langLinkedFromDomain = new Set();
      topRepos.forEach(function (repo) {
        const domId = domainIdByName.get(cleanLabel(repo.domain, 30, "Other"));
        const langId = repo.language ? langIdByName.get(cleanLabel(repo.language, 24, "")) : null;
        if (domId && langId) {
          const pairKey = `${domId}->${langId}`;
          if (!langLinkedFromDomain.has(pairKey)) {
            langLinkedFromDomain.add(pairKey);
            edges.push({ id: `e-${domId}-${langId}`, from: domId, to: langId, tone: "domain" });
          }
        }
      });

      return {
        userLabel,
        repos: list,
        domains,
        languages,
        topRepos,
        nodes,
        edges,
      };
    }

    function positionNodes(nodes) {
      const colLayout = {
        0: { x: 34, w: 196, h: 64 },
        1: { x: 300, w: 204, h: 58 },
        2: { x: 572, w: 196, h: 56 },
        3: { x: 842, w: 240, h: 54 },
      };
      const topY = 58;
      const availH = VIEWBOX_H - topY - 24;
      const positioned = new Map();

      [0, 1, 2, 3].forEach(function (layer) {
        const colNodes = nodes.filter(function (n) {
          return n.layer === layer;
        });
        if (colNodes.length === 0) return;
        const spec = colLayout[layer];
        const step = availH / colNodes.length;
        colNodes.forEach(function (n, idx) {
          const cy = topY + step * (idx + 0.5);
          const y = Math.max(topY, Math.round(cy - spec.h / 2));
          positioned.set(n.id, {
            ...n,
            x: spec.x,
            y,
            w: spec.w,
            h: spec.h,
          });
        });
      });

      return positioned;
    }

    function renderArchMap(container, options) {
      if (!container) return { svg: null, model: null };
      const opts = options && typeof options === "object" ? options : {};
      const activeRepos = Array.isArray(opts.filteredRepos)
        ? opts.filteredRepos
        : Array.isArray(opts.analyzedRepos)
        ? opts.analyzedRepos
        : [];
      const model = buildArchModel(opts.profile, activeRepos);

      container.replaceChildren();

      if (model.repos.length === 0) {
        const wrap = document.createElement("div");
        wrap.className = "graph-fallback";
        const msg = document.createElement("p");
        msg.className = "muted-text";
        msg.textContent = "Chưa có repository phù hợp để vẽ sơ đồ kiến trúc.";
        wrap.appendChild(msg);
        container.appendChild(wrap);
        return { svg: null, model };
      }

      const shell = document.createElement("div");
      shell.className = "arch-map-shell";

      const svg = svgEl("svg", {
        class: "arch-map-svg",
        viewBox: `0 0 ${VIEWBOX_W} ${VIEWBOX_H}`,
        role: "img",
        "aria-label": `Sơ đồ kiến trúc năng lực của ${model.userLabel}`,
      });

      const defs = svgEl("defs");
      const marker = svgEl("marker", {
        id: "archArrowDot",
        viewBox: "0 0 8 8",
        refX: 5,
        refY: 4,
        markerWidth: 5,
        markerHeight: 5,
      });
      marker.appendChild(svgEl("circle", { cx: 4, cy: 4, r: 2.5, fill: "#38bdf8" }));
      defs.appendChild(marker);
      svg.appendChild(defs);

      // Subtle architectural grid dots background inside SVG for clean PNG/SVG export parity
      const bgRect = svgEl("rect", {
        x: 0,
        y: 0,
        width: VIEWBOX_W,
        height: VIEWBOX_H,
        fill: "#090d14",
        rx: 8,
      });
      svg.appendChild(bgRect);

      const columns = [
        { x: 34, w: 196, label: "DEVELOPER" },
        { x: 300, w: 204, label: "LĨNH VỰC CHÍNH" },
        { x: 572, w: 196, label: "NGÔN NGỮ CỐT LÕI" },
        { x: 842, w: 240, label: "FLAGSHIP REPOS" },
      ];
      const headersGroup = svgEl("g", { class: "arch-col-headers" });
      columns.forEach(function (col) {
        const box = svgEl("rect", {
          x: col.x,
          y: 14,
          width: col.w,
          height: 28,
          rx: 6,
          fill: "#111827",
          stroke: "rgba(148, 163, 184, 0.2)",
        });
        const label = svgEl("text", {
          x: col.x + col.w / 2,
          y: 32,
          "text-anchor": "middle",
          fill: "#94a3b8",
          "font-size": 10.5,
          "font-weight": 600,
          "font-family": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        });
        label.textContent = col.label;
        headersGroup.appendChild(box);
        headersGroup.appendChild(label);
      });
      svg.appendChild(headersGroup);

      const positioned = positionNodes(model.nodes);
      const adjacency = new Map();
      positioned.forEach(function (_, id) {
        adjacency.set(id, new Set([id]));
      });
      model.edges.forEach(function (edge) {
        if (adjacency.has(edge.from) && adjacency.has(edge.to)) {
          adjacency.get(edge.from).add(edge.to);
          adjacency.get(edge.to).add(edge.from);
        }
      });

      const edgesGroup = svgEl("g", { class: "arch-edges" });
      const edgeElements = [];

      model.edges.forEach(function (edge) {
        const src = positioned.get(edge.from);
        const dst = positioned.get(edge.to);
        if (!src || !dst) return;
        const x1 = src.x + src.w;
        const y1 = src.y + src.h / 2;
        const x2 = dst.x;
        const y2 = dst.y + dst.h / 2;
        const midX = (x1 + x2) / 2;
        const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
        const strokeColor =
          edge.tone === "lang"
            ? "rgba(251, 191, 36, 0.35)"
            : edge.tone === "repo"
            ? "rgba(129, 140, 248, 0.36)"
            : "rgba(56, 189, 248, 0.42)";
        const pathEl = svgEl("path", {
          d,
          fill: "none",
          stroke: strokeColor,
          "stroke-width": edge.tone === "lang" ? 1.5 : 1.9,
          "stroke-dasharray": edge.tone === "lang" ? "5 4" : null,
          "marker-end": "url(#archArrowDot)",
          class: "arch-edge-path",
          "data-from": edge.from,
          "data-to": edge.to,
        });
        edgesGroup.appendChild(pathEl);
        edgeElements.push({ el: pathEl, from: edge.from, to: edge.to });
      });
      svg.appendChild(edgesGroup);

      const nodesGroup = svgEl("g", { class: "arch-nodes" });
      const nodeElements = new Map();

      function applyFocus(activeId) {
        if (!activeId) {
          nodeElements.forEach(function (el) {
            el.classList.remove("is-dimmed", "is-highlighted");
          });
          edgeElements.forEach(function (item) {
            item.el.classList.remove("is-dimmed", "is-highlighted");
          });
          return;
        }
        const neighbors = adjacency.get(activeId) || new Set([activeId]);
        nodeElements.forEach(function (el, id) {
          const hit = neighbors.has(id);
          el.classList.toggle("is-highlighted", hit);
          el.classList.toggle("is-dimmed", !hit);
        });
        edgeElements.forEach(function (item) {
          const hit = item.from === activeId || item.to === activeId;
          item.el.classList.toggle("is-highlighted", hit);
          item.el.classList.toggle("is-dimmed", !hit);
        });
      }

      positioned.forEach(function (node) {
        const g = svgEl("g", {
          class: `arch-node arch-node-${node.kind}`,
          tabindex: node.kind === "user" ? null : 0,
          role: node.kind === "user" ? null : "button",
          "aria-label": `${node.title} (${node.sublabel})`,
          "data-node-id": node.id,
        });

        g.appendChild(
          svgEl("rect", {
            x: node.x,
            y: node.y,
            width: node.w,
            height: node.h,
            rx: 9,
            fill: node.fill,
            stroke: node.stroke,
            "stroke-width": 1.35,
          })
        );

        g.appendChild(
          svgEl("rect", {
            x: node.x,
            y: node.y + 8,
            width: 4,
            height: Math.max(12, node.h - 16),
            rx: 2,
            fill: node.accent,
          })
        );

        const titleEl = svgEl("text", {
          x: node.x + 14,
          y: node.y + 24,
          fill: "#e6edf3",
          "font-size": 12.5,
          "font-weight": 600,
          "font-family": "system-ui, -apple-system, Segoe UI, sans-serif",
        });
        titleEl.textContent = node.title;
        g.appendChild(titleEl);

        const subEl = svgEl("text", {
          x: node.x + 14,
          y: node.y + 42,
          fill: "#94a3b8",
          "font-size": 10.5,
          "font-family": "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        });
        subEl.textContent = node.sublabel;
        g.appendChild(subEl);

        g.addEventListener("mouseenter", function () {
          applyFocus(node.id);
        });
        g.addEventListener("mouseleave", function () {
          applyFocus(null);
        });
        g.addEventListener("focus", function () {
          applyFocus(node.id);
        });
        g.addEventListener("blur", function () {
          applyFocus(null);
        });

        function triggerSelect() {
          if (node.kind === "domain" && typeof opts.onSelectDomain === "function") {
            opts.onSelectDomain(node.payload);
          } else if (node.kind === "language" && typeof opts.onSelectLanguage === "function") {
            opts.onSelectLanguage(node.payload);
          } else if (node.kind === "repo" && typeof opts.onSelectRepo === "function") {
            opts.onSelectRepo(node.payload);
          }
        }

        if (node.kind !== "user") {
          g.addEventListener("click", triggerSelect);
          g.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              triggerSelect();
            }
          });
        }

        nodesGroup.appendChild(g);
        nodeElements.set(node.id, g);
      });
      svg.appendChild(nodesGroup);

      // ViewBox pan/zoom controller
      const vb = { x: 0, y: 0, w: VIEWBOX_W, h: VIEWBOX_H };
      function syncViewBox() {
        svg.setAttribute("viewBox", `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`);
      }
      function zoomBy(factor) {
        const nextW = Math.max(480, Math.min(VIEWBOX_W * 1.4, vb.w * factor));
        const nextH = nextW * (VIEWBOX_H / VIEWBOX_W);
        vb.x += (vb.w - nextW) / 2;
        vb.y += (vb.h - nextH) / 2;
        vb.w = nextW;
        vb.h = nextH;
        syncViewBox();
      }
      function resetViewBox() {
        vb.x = 0;
        vb.y = 0;
        vb.w = VIEWBOX_W;
        vb.h = VIEWBOX_H;
        syncViewBox();
      }

      let dragState = null;
      svg.addEventListener("pointerdown", function (e) {
        if (e.button !== 0) return;
        if (e.target && e.target.closest && e.target.closest("[data-node-id]")) return;
        dragState = { clientX: e.clientX, clientY: e.clientY, x: vb.x, y: vb.y };
      });
      svg.addEventListener("pointermove", function (e) {
        if (!dragState) return;
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dx = ((e.clientX - dragState.clientX) / rect.width) * vb.w;
        const dy = ((e.clientY - dragState.clientY) / rect.height) * vb.h;
        vb.x = dragState.x - dx;
        vb.y = dragState.y - dy;
        syncViewBox();
      });
      svg.addEventListener("pointerup", function () {
        dragState = null;
      });
      svg.addEventListener("pointerleave", function () {
        dragState = null;
      });
      svg.addEventListener(
        "wheel",
        function (e) {
          e.preventDefault();
          zoomBy(e.deltaY > 0 ? 1.1 : 0.9);
        },
        { passive: false }
      );

      const toolbar = document.createElement("div");
      toolbar.className = "arch-map-toolbar";
      const controls = [
        { label: "+", title: "Phóng to sơ đồ", fn: function () { zoomBy(0.84); } },
        { label: "−", title: "Thu nhỏ sơ đồ", fn: function () { zoomBy(1.18); } },
        { label: "Fit", title: "Đặt lại góc nhìn", fn: resetViewBox },
      ];
      controls.forEach(function (ctrl) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-secondary btn-compact";
        b.title = ctrl.title;
        b.textContent = ctrl.label;
        b.addEventListener("click", ctrl.fn);
        toolbar.appendChild(b);
      });

      shell.appendChild(svg);
      shell.appendChild(toolbar);
      container.appendChild(shell);
      return { svg, model };
    }

    function serializeArchSvg(svgEl) {
      if (!svgEl) return "";
      const clone = svgEl.cloneNode(true);
      clone.setAttribute("xmlns", SVG_NS);
      clone.setAttribute("width", String(VIEWBOX_W));
      clone.setAttribute("height", String(VIEWBOX_H));
      clone.setAttribute("viewBox", `0 0 ${VIEWBOX_W} ${VIEWBOX_H}`);
      return new XMLSerializer().serializeToString(clone);
    }

    function triggerBlobDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
    }

    function downloadArchSvg(svgEl, filename) {
      const xml = serializeArchSvg(svgEl);
      if (!xml) return false;
      const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
      triggerBlobDownload(blob, filename || "developer-architecture.svg");
      return true;
    }

    function downloadArchPng(svgEl, filename) {
      const xml = serializeArchSvg(svgEl);
      if (!xml) return false;
      const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = function () {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = VIEWBOX_W * 2;
          canvas.height = VIEWBOX_H * 2;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.fillStyle = "#090d14";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          }
          if (typeof canvas.toBlob === "function") {
            canvas.toBlob(function (pngBlob) {
              if (pngBlob) {
                triggerBlobDownload(pngBlob, filename || "developer-architecture.png");
              }
            }, "image/png");
          }
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(blobUrl);
      };
      img.src = blobUrl;
      return true;
    }

    function buildRepoArchifySpec(repo, options) {
      const r = repo && typeof repo === "object" ? repo : {};
      const opts = options && typeof options === "object" ? options : {};
      const enrichment =
        opts.enrichment && typeof opts.enrichment === "object" ? opts.enrichment : null;

      const repoName = cleanLabel(r.name, 42, "repository");
      const domain = cleanLabel(r.domain, 36, "Other");
      const primaryLang = cleanLabel(r.language, 24, "Multi-language");
      const stackList = Array.isArray(r.techStack) ? r.techStack.slice(0, 4) : [];
      const langEntries = enrichment && enrichment.languages
        ? Object.keys(enrichment.languages).slice(0, 3)
        : [];
      const stackSummary = stackList.length > 0
        ? stackList.slice(0, 2).join(", ")
        : langEntries.length > 0
        ? langEntries.join(", ")
        : primaryLang;

      const isClientDomain = /Web|Mobile|Game|Learning/i.test(domain);
      const isSecurityDomain = /Security/i.test(domain);
      const isDataDomain = /AI|Data|Database/i.test(domain);

      const coreType = isClientDomain
        ? "frontend"
        : isSecurityDomain
        ? "security"
        : "backend";

      const components = [
        {
          id: "consumer",
          type: "external",
          label: "Developer / User",
          sublabel: "GitHub Consumer",
          pos: [40, 260],
          size: [145, 62],
        },
        {
          id: "repo_core",
          type: coreType,
          label: cleanLabel(repoName, 24, "Repository"),
          sublabel: `${domain} · ${primaryLang}`,
          pos: [275, 260],
          size: [170, 64],
        },
        {
          id: "runtime_stack",
          type: isClientDomain ? "backend" : "cloud",
          label: cleanLabel(stackSummary, 24, primaryLang),
          sublabel: "Core Stack",
          pos: [535, 260],
          size: [165, 62],
        },
        {
          id: "github_host",
          type: "cloud",
          label: "GitHub Platform",
          sublabel: r.has_pages ? "Pages + Releases" : "Source Hosting",
          pos: [795, 260],
          size: [155, 62],
        },
      ];

      const connections = [
        {
          id: "use_repo",
          from: "consumer",
          to: "repo_core",
          label: r.fork ? "fork & extend" : "clone / run",
          variant: "emphasis",
        },
        {
          id: "core_to_stack",
          from: "repo_core",
          to: "runtime_stack",
          label: cleanLabel(primaryLang, 18, "runtime"),
        },
        {
          id: "stack_to_host",
          from: "runtime_stack",
          to: "github_host",
          label: r.has_pages ? "Pages build" : "git push",
          variant: "dashed",
        },
      ];

      const wrappedIds = ["repo_core", "runtime_stack"];
      if (isDataDomain || stackList.length > 0) {
        components.push({
          id: "aux_layer",
          type: isDataDomain ? "database" : isSecurityDomain ? "security" : "messagebus",
          label: isDataDomain
            ? "Data & Artifacts"
            : isSecurityDomain
            ? "Security Controls"
            : "Automation / Tools",
          sublabel: cleanLabel(stackList[0] || domain, 22, "Module"),
          pos: [535, 110],
          size: [165, 62],
        });
        wrappedIds.push("aux_layer");
        connections.push({
          id: "stack_to_aux",
          from: "runtime_stack",
          to: "aux_layer",
          label: "integrates",
          fromSide: "top",
          toSide: "bottom",
          labelDy: -66,
        });
      }

      const strengths = Array.isArray(r.strengths)
        ? r.strengths.slice(0, 3).map(function (st) {
            return cleanLabel(`${st.label}: ${st.detail}`, 84, st.label);
          })
        : [];
      if (strengths.length === 0) {
        strengths.push(`${r.stargazers_count || 0} stars, ${r.forks_count || 0} forks`);
      }

      const needScores = r.needScores && typeof r.needScores === "object" ? r.needScores : {};
      const needItems = [
        `Learn / Reference: ${needScores.learning ?? 0}/100`,
        `Direct Use: ${needScores.use ?? 0}/100`,
        `Fork & Extend: ${needScores.fork ?? 0}/100`,
        `Contribute: ${needScores.contribute ?? 0}/100`,
      ];

      return {
        schema_version: 1,
        diagram_type: "architecture",
        meta: {
          title: `${repoName} Architecture`,
          quality_profile: "showcase",
          views: [
            {
              id: "main_flow",
              label: "Core Execution Path",
              focus: ["consumer", "repo_core", "runtime_stack", "github_host"],
              note: "Follow how consumers run and deploy this repository.",
            },
            {
              id: "stack_view",
              label: "Stack & Hosting",
              focus: wrappedIds.concat(["github_host"]),
              note: "Focus on core technologies and GitHub distribution.",
            },
          ],
        },
        components,
        boundaries: [
          {
            kind: "region",
            label: `${domain} Boundary`,
            wraps: wrappedIds,
          },
        ],
        connections,
        cards: [
          {
            dot: "cyan",
            title: "Domain & Stack",
            items: [
              `Domain: ${domain}`,
              `Primary language: ${primaryLang}`,
              `Stack: ${stackSummary}`,
            ],
          },
          {
            dot: "emerald",
            title: "Capabilities & Strengths",
            items: strengths,
          },
          {
            dot: "amber",
            title: "Need Fit Assessment",
            items: needItems,
          },
        ],
      };
    }

    return {
      buildArchModel,
      renderArchMap,
      serializeArchSvg,
      downloadArchSvg,
      downloadArchPng,
      buildRepoArchifySpec,
    };
  }
);
