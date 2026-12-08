(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory(root, ns.Sanitize);
  ns.Charts = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (root, Sanitize) {
  "use strict";

  const PALETTE = [
    "#38bdf8",
    "#34d399",
    "#818cf8",
    "#fbbf24",
    "#f472b6",
    "#2dd4bf",
    "#60a5fa",
    "#94a3b8",
  ];

  let domainChartInstance = null;
  let languageChartInstance = null;

  function cleanLabel(value, fallback) {
    if (Sanitize && typeof Sanitize.cleanText === "function") {
      const cleaned = Sanitize.cleanText(value, 48);
      return cleaned || fallback;
    }
    const text = String(value == null ? "" : value).trim();
    return text || fallback;
  }

  function destroyInstance(instance) {
    if (instance && typeof instance.destroy === "function") {
      try {
        instance.destroy();
      } catch (_) {
        // Ignore teardown errors from partially initialized chart instances
      }
    }
    return null;
  }

  function destroyCharts() {
    domainChartInstance = destroyInstance(domainChartInstance);
    languageChartInstance = destroyInstance(languageChartInstance);
  }

  function getLanguageColor(label, idx) {
    const LangIcons = root.KnowProfile && root.KnowProfile.LangIcons;
    if (LangIcons && typeof LangIcons.getLangMeta === "function") {
      const meta = LangIcons.getLangMeta(label);
      if (meta && meta.color) return meta.color;
    }
    return PALETTE[idx % PALETTE.length];
  }

  function renderFallbackBars(container, items, total, emptyMessage, useLangColors) {
    if (!container) return;
    container.replaceChildren();
    container.hidden = false;

    if (!Array.isArray(items) || items.length === 0 || total <= 0) {
      const msg = document.createElement("p");
      msg.className = "muted-text";
      msg.textContent = emptyMessage;
      container.appendChild(msg);
      return;
    }

    items.forEach(function (entry, idx) {
      const row = document.createElement("div");
      row.className = "fallback-bar-row";

      const meta = document.createElement("div");
      meta.className = "fallback-bar-meta";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = entry.label;

      const pct = Math.max(0, Math.round((entry.count / total) * 100));
      const valSpan = document.createElement("span");
      valSpan.textContent = `${entry.count} (${pct}%)`;

      meta.appendChild(nameSpan);
      meta.appendChild(valSpan);

      const track = document.createElement("div");
      track.className = "fallback-bar-track";

      const fill = document.createElement("div");
      fill.className = "fallback-bar-fill";
      fill.style.width = `${pct}%`;
      fill.style.background = useLangColors
        ? getLanguageColor(entry.label, idx)
        : PALETTE[idx % PALETTE.length];

      track.appendChild(fill);
      row.appendChild(meta);
      row.appendChild(track);
      container.appendChild(row);
    });
  }

  function aggregateCounts(repos, keyFn, limit) {
    const counts = new Map();
    for (const repo of repos) {
      if (!repo || typeof repo !== "object") continue;
      const key = keyFn(repo);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .map(function (pair) {
        return { label: pair[0], count: pair[1] };
      })
      .sort(function (a, b) {
        if (b.count !== a.count) return b.count - a.count;
        return a.label.localeCompare(b.label);
      });

    return typeof limit === "number" && limit > 0
      ? entries.slice(0, limit)
      : entries;
  }

  function renderCharts(analyzedRepos, refs) {
    const safeRefs = refs && typeof refs === "object" ? refs : {};
    const repos = Array.isArray(analyzedRepos) ? analyzedRepos : [];
    const domainCanvas = safeRefs.domainCanvas || null;
    const languageCanvas = safeRefs.languageCanvas || null;
    const domainFallback = safeRefs.domainFallback || null;
    const languageFallback = safeRefs.languageFallback || null;

    destroyCharts();

    const domainItems = aggregateCounts(
      repos,
      function (r) {
        return cleanLabel(r.domain, "Other");
      },
      8
    );

    const langItems = aggregateCounts(
      repos,
      function (r) {
        return cleanLabel(r.language, "(None)");
      },
      6
    );

    const hasChartJs = typeof root.Chart === "function";

    if (!hasChartJs || repos.length === 0) {
      if (domainCanvas) domainCanvas.hidden = true;
      if (languageCanvas) languageCanvas.hidden = true;
      renderFallbackBars(
        domainFallback,
        domainItems,
        repos.length,
        "Chưa có dữ liệu repository để hiển thị biểu đồ lĩnh vực."
      );
      renderFallbackBars(
        languageFallback,
        langItems,
        repos.length,
        "Chưa có dữ liệu ngôn ngữ lập trình.",
        true
      );
      return { usedFallback: true };
    }

    let domainOk = false;
    if (domainCanvas) {
      try {
        domainCanvas.hidden = false;
        if (domainFallback) domainFallback.hidden = true;
        domainChartInstance = new root.Chart(domainCanvas, {
          type: "doughnut",
          data: {
            labels: domainItems.map(function (item) {
              return item.label;
            }),
            datasets: [
              {
                data: domainItems.map(function (item) {
                  return item.count;
                }),
                backgroundColor: domainItems.map(function (_, idx) {
                  return PALETTE[idx % PALETTE.length];
                }),
                borderColor: "#0d1117",
                borderWidth: 2,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
              legend: {
                position: "bottom",
                labels: {
                  color: "#e6edf3",
                  boxWidth: 12,
                  padding: 10,
                },
              },
            },
          },
        });
        domainOk = true;
      } catch (_) {
        domainChartInstance = destroyInstance(domainChartInstance);
        domainCanvas.hidden = true;
        renderFallbackBars(
          domainFallback,
          domainItems,
          repos.length,
          "Chưa có dữ liệu repository để hiển thị biểu đồ lĩnh vực."
        );
      }
    }

    let langOk = false;
    if (languageCanvas) {
      try {
        languageCanvas.hidden = false;
        if (languageFallback) languageFallback.hidden = true;
        languageChartInstance = new root.Chart(languageCanvas, {
          type: "bar",
          data: {
            labels: langItems.map(function (item) {
              return item.label;
            }),
            datasets: [
              {
                label: "Repositories",
                data: langItems.map(function (item) {
                  return item.count;
                }),
                backgroundColor: langItems.map(function (item, idx) {
                  return getLanguageColor(item.label, idx);
                }),
                borderRadius: 5,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
              legend: { display: false },
            },
            scales: {
              y: {
                beginAtZero: true,
                ticks: { color: "#94a3b8", precision: 0 },
                grid: { color: "rgba(148, 163, 184, 0.1)" },
              },
              x: {
                ticks: { color: "#e6edf3" },
                grid: { display: false },
              },
            },
          },
        });
        langOk = true;
      } catch (_) {
        languageChartInstance = destroyInstance(languageChartInstance);
        languageCanvas.hidden = true;
        renderFallbackBars(
          languageFallback,
          langItems,
          repos.length,
          "Chưa có dữ liệu ngôn ngữ lập trình.",
          true
        );
      }
    }

    return { usedFallback: !(domainOk && langOk) };
  }

  return {
    renderCharts,
    destroyCharts,
  };
});
