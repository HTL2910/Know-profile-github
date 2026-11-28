(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory(root, ns.Sanitize);
  ns.Graph = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (root, Sanitize) {
  "use strict";

  let networkInstance = null;
  let fitTimerId = null;

  function cleanLabel(value, maxLen, fallback) {
    if (Sanitize && typeof Sanitize.cleanText === "function") {
      const cleaned = Sanitize.cleanText(value, maxLen);
      return cleaned || fallback;
    }
    const raw = String(value == null ? "" : value).trim();
    if (!raw) return fallback;
    return maxLen && raw.length > maxLen ? raw.slice(0, maxLen) + "…" : raw;
  }

  function createPlainTooltip(lines) {
    const box = document.createElement("div");
    box.style.whiteSpace = "pre-line";
    box.style.maxWidth = "260px";
    box.style.fontSize = "12px";
    box.textContent = (Array.isArray(lines) ? lines : [lines])
      .filter(Boolean)
      .join("\n");
    return box;
  }

  function destroyGraph() {
    if (fitTimerId !== null) {
      clearTimeout(fitTimerId);
      fitTimerId = null;
    }
    if (networkInstance && typeof networkInstance.destroy === "function") {
      try {
        networkInstance.destroy();
      } catch (_) {
        // Ignore teardown errors
      }
    }
    networkInstance = null;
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

  function renderDomFallback(container, model, callbacks) {
    container.replaceChildren();
    const wrap = document.createElement("div");
    wrap.className = "graph-fallback";

    const header = document.createElement("div");
    header.className = "graph-fallback-group";
    const h4 = document.createElement("h4");
    h4.textContent = `Hồ sơ: ${model.userLabel}`;
    header.appendChild(h4);

    if (model.repos.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted-text";
      empty.textContent =
        "Chưa có repository phù hợp để hiển thị Knowledge Graph.";
      header.appendChild(empty);
      wrap.appendChild(header);
      container.appendChild(wrap);
      return;
    }
    wrap.appendChild(header);

    function appendChipGroup(title, entries, onClickFn) {
      if (!entries.length) return;
      const group = document.createElement("div");
      group.className = "graph-fallback-group";
      const heading = document.createElement("h4");
      heading.textContent = title;
      group.appendChild(heading);

      const chips = document.createElement("div");
      chips.className = "graph-fallback-chips";
      entries.forEach(function (entry) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "graph-chip-btn btn-secondary";
        btn.textContent = entry.text;
        btn.addEventListener("click", function () {
          if (typeof onClickFn === "function") {
            onClickFn(entry.payload);
          }
        });
        chips.appendChild(btn);
      });
      group.appendChild(chips);
      wrap.appendChild(group);
    }

    appendChipGroup(
      "Lĩnh vực",
      model.domains.map(function (d) {
        return { text: `${d.name} (${d.count})`, payload: d.name };
      }),
      callbacks.onSelectDomain
    );

    appendChipGroup(
      "Ngôn ngữ chính",
      model.languages.map(function (l) {
        return { text: `${l.name} (${l.count})`, payload: l.name };
      }),
      callbacks.onSelectLanguage
    );

    appendChipGroup(
      "Repository tiêu biểu",
      model.topRepos.map(function (r) {
        return {
          text: `${cleanLabel(r.name, 28, "repo")} (${r.stargazers_count || 0}★)`,
          payload: r,
        };
      }),
      callbacks.onSelectRepo
    );

    container.appendChild(wrap);
  }

  function buildGraphModel(profile, repos) {
    const userLabel = cleanLabel(
      (profile && (profile.displayName || profile.name || profile.username || profile.login)) ||
        "User",
      28,
      "User"
    );

    const domainCounts = new Map();
    const langCounts = new Map();
    const techCounts = new Map();

    for (const repo of repos) {
      if (!repo || typeof repo !== "object") continue;
      const domain = cleanLabel(repo.domain, 40, "Other");
      domainCounts.set(domain, (domainCounts.get(domain) || 0) + 1);

      if (repo.language) {
        const lang = cleanLabel(repo.language, 32, "");
        if (lang) langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
      }

      if (Array.isArray(repo.techStack)) {
        for (const tech of repo.techStack) {
          const cleanTech = cleanLabel(tech, 32, "");
          if (cleanTech) {
            techCounts.set(cleanTech, (techCounts.get(cleanTech) || 0) + 1);
          }
        }
      }
    }

    const domains = Array.from(domainCounts.entries())
      .map(function (pair) {
        return { name: pair[0], count: pair[1] };
      })
      .sort(function (a, b) {
        return b.count - a.count;
      });

    const languages = Array.from(langCounts.entries())
      .map(function (pair) {
        return { name: pair[0], count: pair[1] };
      })
      .sort(function (a, b) {
        return b.count - a.count;
      })
      .slice(0, 6);

    const techStack = Array.from(techCounts.entries())
      .map(function (pair) {
        return { name: pair[0], count: pair[1] };
      })
      .sort(function (a, b) {
        return b.count - a.count;
      })
      .slice(0, 6);

    const topRepos = selectTopRepos(repos, 15);

    return {
      userLabel,
      repos,
      domains,
      languages,
      techStack,
      topRepos,
    };
  }

  function renderKnowledgeGraph(container, options) {
    if (!container) return { usedFallback: true };
    destroyGraph();

    const opts = options && typeof options === "object" ? options : {};
    const activeRepos = Array.isArray(opts.filteredRepos)
      ? opts.filteredRepos
      : Array.isArray(opts.analyzedRepos)
      ? opts.analyzedRepos
      : [];

    const callbacks = {
      onSelectDomain: opts.onSelectDomain,
      onSelectLanguage: opts.onSelectLanguage,
      onSelectRepo: opts.onSelectRepo,
    };

    const model = buildGraphModel(opts.profile, activeRepos);
    const hasVis = Boolean(
      root.vis &&
      typeof root.vis.Network === "function" &&
      typeof root.vis.DataSet === "function"
    );

    if (!hasVis || activeRepos.length === 0) {
      renderDomFallback(container, model, callbacks);
      return { usedFallback: true };
    }

    try {
      const nodes = [];
      const edges = [];
      const nodeIds = new Set();
      const nodeActions = new Map();

      nodes.push({
        id: "user",
        label: model.userLabel,
        title: createPlainTooltip([
          model.userLabel,
          `Repository đang hiển thị: ${activeRepos.length}`,
        ]),
        color: "#38bdf8",
        size: 32,
        font: { color: "#ffffff", size: 15 },
      });
      nodeIds.add("user");

      model.domains.forEach(function (d, idx) {
        const id = `domain:${idx}`;
        nodes.push({
          id,
          label: cleanLabel(d.name, 26, "Other"),
          title: createPlainTooltip([`Lĩnh vực: ${d.name}`, `${d.count} repositories`]),
          color: "#34d399",
          size: 18 + Math.min(14, d.count * 2),
          font: { color: "#ffffff", size: 12 },
        });
        edges.push({ from: "user", to: id });
        nodeIds.add(id);
        nodeActions.set(id, function () {
          if (typeof callbacks.onSelectDomain === "function") {
            callbacks.onSelectDomain(d.name);
          }
        });
      });

      const domainIdByName = new Map();
      model.domains.forEach(function (d, idx) {
        domainIdByName.set(d.name, `domain:${idx}`);
      });

      const langIdByName = new Map();
      model.languages.forEach(function (l, idx) {
        const id = `lang:${idx}`;
        langIdByName.set(l.name, id);
        nodes.push({
          id,
          label: cleanLabel(l.name, 22, "Lang"),
          title: createPlainTooltip([`Ngôn ngữ: ${l.name}`, `${l.count} repositories`]),
          color: "#fbbf24",
          size: 15 + Math.min(10, l.count * 2),
          font: { color: "#ffffff", size: 11 },
        });
        nodeIds.add(id);
        nodeActions.set(id, function () {
          if (typeof callbacks.onSelectLanguage === "function") {
            callbacks.onSelectLanguage(l.name);
          }
        });
      });

      const techIdByName = new Map();
      model.techStack.forEach(function (t, idx) {
        const id = `tech:${idx}`;
        techIdByName.set(t.name, id);
        nodes.push({
          id,
          label: cleanLabel(t.name, 22, "Tech"),
          title: createPlainTooltip([`Công nghệ: ${t.name}`, `${t.count} repositories`]),
          color: "#60a5fa",
          size: 14 + Math.min(8, t.count * 2),
          font: { color: "#ffffff", size: 11 },
        });
        nodeIds.add(id);
      });

      model.topRepos.forEach(function (repo, idx) {
        const id = `repo:${idx}`;
        const repoLabel = cleanLabel(repo.name, 26, "repo");
        const repoDomain = cleanLabel(repo.domain, 40, "Other");
        const langText = repo.language ? cleanLabel(repo.language, 24, "-") : "-";
        nodes.push({
          id,
          label: repoLabel,
          title: createPlainTooltip([
            cleanLabel(repo.name, 60, "repo"),
            `Lĩnh vực: ${repoDomain}`,
            `Ngôn ngữ: ${langText} | Stars: ${repo.stargazers_count || 0}`,
          ]),
          color: "#818cf8",
          size: 13,
          font: { color: "#e6edf3", size: 11 },
        });
        nodeIds.add(id);

        const domainId = domainIdByName.get(repoDomain);
        if (domainId && nodeIds.has(domainId)) {
          edges.push({ from: domainId, to: id });
        } else {
          edges.push({ from: "user", to: id });
        }

        if (repo.language) {
          const langId = langIdByName.get(cleanLabel(repo.language, 32, ""));
          if (langId && nodeIds.has(langId)) {
            edges.push({ from: id, to: langId });
          }
        }

        if (Array.isArray(repo.techStack)) {
          repo.techStack.slice(0, 2).forEach(function (tech) {
            const techId = techIdByName.get(cleanLabel(tech, 32, ""));
            if (techId && nodeIds.has(techId)) {
              edges.push({ from: id, to: techId });
            }
          });
        }

        nodeActions.set(id, function () {
          if (typeof callbacks.onSelectRepo === "function") {
            callbacks.onSelectRepo(repo);
          }
        });
      });

      container.replaceChildren();
      const data = {
        nodes: new root.vis.DataSet(nodes),
        edges: new root.vis.DataSet(edges),
      };
      const visOptions = {
        physics: {
          stabilization: { iterations: 90 },
          barnesHut: { gravitationalConstant: -11000, springLength: 165 },
        },
        interaction: {
          hover: true,
          tooltipDelay: 100,
          navigationButtons: true,
        },
        nodes: { shape: "dot" },
        edges: {
          color: { color: "#30363d", highlight: "#58a6ff" },
        },
      };

      networkInstance = new root.vis.Network(container, data, visOptions);
      networkInstance.on("click", function (params) {
        if (!params || !Array.isArray(params.nodes) || params.nodes.length === 0) {
          return;
        }
        const clickedId = params.nodes[0];
        const handler = nodeActions.get(clickedId);
        if (typeof handler === "function") {
          handler();
        }
      });

      fitTimerId = setTimeout(function () {
        fitTimerId = null;
        if (networkInstance && typeof networkInstance.fit === "function") {
          try {
            networkInstance.fit();
          } catch (_) {
            // Ignore fit errors if container resized/hidden
          }
        }
      }, 350);

      return { usedFallback: false };
    } catch (_) {
      destroyGraph();
      renderDomFallback(container, model, callbacks);
      return { usedFallback: true };
    }
  }

  function fitGraph() {
    if (networkInstance && typeof networkInstance.fit === "function") {
      try {
        networkInstance.redraw?.();
        networkInstance.fit();
      } catch (_) {
        // Ignore fit errors
      }
    }
  }

  return {
    renderKnowledgeGraph,
    destroyGraph,
    fitGraph,
  };
});
