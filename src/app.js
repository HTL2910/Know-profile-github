(function (root, factory) {
  "use strict";
  const ns = (root.KnowProfile = root.KnowProfile || {});
  const api = factory(
    root,
    ns.Sanitize,
    ns.GitHubApi,
    ns.Analyzer,
    ns.Charts,
    ns.Graph,
    ns.LangIcons,
    ns.ArchMap
  );
  ns.App = api;
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
})(
  typeof globalThis !== "undefined" ? globalThis : window,
  function (root, Sanitize, GitHubApi, Analyzer, Charts, Graph, LangIcons, ArchMap) {
    "use strict";

    const DEFAULT_CRITERIA = {
      need: "all",
      domain: "all",
      language: "all",
      origin: "all",
      search: "",
      sort: "updated",
    };

    const state = {
      rawProfile: null,
      analyzedRepos: [],
      profileIntel: null,
      filteredRepos: [],
      rateLimit: null,
      criteria: { ...DEFAULT_CRITERIA },
      viewMode: "cards",
      graphViewMode: "network",
      pageSizeMode: "auto",
      currentPage: 1,
      enrichmentsByKey: new Map(),
      analyzeRequestId: 0,
      drawerRequestId: 0,
      activeRepoKey: null,
    };

    let els = {};
    let initialized = false;
    let activeArchSvg = null;

    function byId(id) {
      return document.getElementById(id);
    }

    function collectElements() {
      els = {
        mainContent: byId("mainContent"),
        lookupForm: byId("lookupForm"),
        usernameInput: byId("usernameInput"),
        tokenInput: byId("tokenInput"),
        analyzeBtn: byId("analyzeBtn"),
        refreshBtn: byId("refreshBtn"),
        statusBanner: byId("statusBanner"),
        statusMessage: byId("statusMessage"),
        rateLimitInfo: byId("rateLimitInfo"),
        profileSection: byId("profileSection"),
        analyticsDeck: byId("analyticsDeck"),
        graphBox: byId("graphBox"),
        graphModeNetworkBtn: byId("graphModeNetworkBtn"),
        graphModeArchBtn: byId("graphModeArchBtn"),
        graphExportSvgBtn: byId("graphExportSvgBtn"),
        graphExportPngBtn: byId("graphExportPngBtn"),
        graphExpandBtn: byId("graphExpandBtn"),
        profileAvatarWrap: byId("profileAvatarWrap"),
        profileName: byId("profileName"),
        profileHandle: byId("profileHandle"),
        profileArchetype: byId("profileArchetype"),
        profileBio: byId("profileBio"),
        profileMetaLinks: byId("profileMetaLinks"),
        profileSummary: byId("profileSummary"),
        profileStats: byId("profileStats"),
        profileDomains: byId("profileDomains"),
        profileLanguages: byId("profileLanguages"),
        profileTechStack: byId("profileTechStack"),
        profileStrengths: byId("profileStrengths"),
        profileFlagships: byId("profileFlagships"),
        domainChart: byId("domainChart"),
        languageChart: byId("languageChart"),
        domainChartFallback: byId("domainChartFallback"),
        languageChartFallback: byId("languageChartFallback"),
        knowledgeGraph: byId("knowledgeGraph"),
        reposSection: byId("reposSection"),
        domainFilter: byId("domainFilter"),
        languageFilter: byId("languageFilter"),
        originFilter: byId("originFilter"),
        sortSelect: byId("sortSelect"),
        searchInput: byId("searchInput"),
        viewCardsBtn: byId("viewCardsBtn"),
        viewTableBtn: byId("viewTableBtn"),
        pageSizeSelect: byId("pageSizeSelect"),
        paginationBar: byId("paginationBar"),
        paginationSummary: byId("paginationSummary"),
        prevPageBtn: byId("prevPageBtn"),
        pageIndicator: byId("pageIndicator"),
        nextPageBtn: byId("nextPageBtn"),
        repoCount: byId("repoCount"),
        repoTableWrapper: byId("repoTableWrapper"),
        repoTable: byId("repoTable"),
        repoTableBody: byId("repoTableBody"),
        backToTopBtn: byId("backToTopBtn"),
        repoDrawer: byId("repoDrawer"),
        drawerLangAvatar: byId("drawerLangAvatar"),
        drawerTitle: byId("drawerTitle"),
        drawerMeta: byId("drawerMeta"),
        drawerBadges: byId("drawerBadges"),
        drawerDescription: byId("drawerDescription"),
        drawerLinks: byId("drawerLinks"),
        drawerCapabilities: byId("drawerCapabilities"),
        drawerStrengths: byId("drawerStrengths"),
        drawerNeedScores: byId("drawerNeedScores"),
        drawerLanguages: byId("drawerLanguages"),
        drawerReadme: byId("drawerReadme"),
        closeDrawerBtn: byId("closeDrawerBtn"),
      };
    }

    function safeText(value, maxLen, fallback) {
      if (Sanitize && typeof Sanitize.cleanText === "function") {
        const cleaned = Sanitize.cleanText(value, maxLen);
        return cleaned || (fallback || "");
      }
      const str = String(value == null ? "" : value).trim();
      if (!str) return fallback || "";
      return maxLen && str.length > maxLen ? str.slice(0, maxLen) + "…" : str;
    }

    function safeUrl(raw) {
      if (Sanitize && typeof Sanitize.safeHttpUrl === "function") {
        return Sanitize.safeHttpUrl(raw);
      }
      return "";
    }

    function createExternalLink(url, label, className) {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      if (className) a.className = className;
      a.textContent = label;
      return a;
    }

    function formatIsoDate(rawDate) {
      if (typeof rawDate !== "string" || !rawDate.trim()) return "-";
      const ms = Date.parse(rawDate);
      if (!Number.isFinite(ms)) return "-";
      return new Date(ms).toISOString().slice(0, 10);
    }

    function formatAccountAge(createdAt) {
      if (typeof createdAt !== "string" || !createdAt.trim()) return "";
      const ms = Date.parse(createdAt);
      if (!Number.isFinite(ms)) return "";
      const years = Math.max(0, (Date.now() - ms) / (1000 * 60 * 60 * 24 * 365.25));
      if (!Number.isFinite(years)) return "";
      return `${years.toFixed(1)} năm`;
    }

    function normalizeDescription(desc) {
      const cleaned = safeText(desc, 0, "");
      if (!cleaned || cleaned === "-" || /^n\/a$/i.test(cleaned)) {
        return { text: "Chưa có mô tả", isEmpty: true };
      }
      return { text: cleaned, isEmpty: false };
    }

    function getRepoKey(repo) {
      const ownerLogin =
        (repo && repo.owner && repo.owner.login) ||
        (state.profileIntel && state.profileIntel.username) ||
        (state.rawProfile && state.rawProfile.login) ||
        "owner";
      return `${String(ownerLogin).toLowerCase()}/${String((repo && repo.name) || "").toLowerCase()}`;
    }

    function setStatus(statusState, message, rateLimit) {
      if (els.statusBanner) {
        els.statusBanner.setAttribute("data-state", statusState);
      }
      if (els.statusMessage) {
        els.statusMessage.textContent = message || "";
      }
      if (rateLimit !== undefined) {
        renderRateLimit(rateLimit);
      }
    }

    function renderRateLimit(rateLimit) {
      if (!els.rateLimitInfo) return;
      if (!rateLimit || typeof rateLimit !== "object") {
        els.rateLimitInfo.textContent = "";
        return;
      }
      const parts = [];
      const rem = rateLimit.remaining;
      const lim = rateLimit.limit;
      if (typeof rem === "number" && Number.isFinite(rem)) {
        if (typeof lim === "number" && Number.isFinite(lim)) {
          parts.push(`API quota: ${rem}/${lim}`);
        } else {
          parts.push(`API quota còn lại: ${rem}`);
        }
      }
      if (typeof rateLimit.resetAt === "number" && Number.isFinite(rateLimit.resetAt)) {
        const dt = new Date(rateLimit.resetAt);
        if (Number.isFinite(dt.getTime())) {
          const hh = String(dt.getHours()).padStart(2, "0");
          const mm = String(dt.getMinutes()).padStart(2, "0");
          parts.push(`Reset ${hh}:${mm}`);
        }
      }
      els.rateLimitInfo.textContent = parts.join(" · ");
    }

    function createStatItem(label, valueText) {
      const item = document.createElement("div");
      item.className = "profile-item";
      const strong = document.createElement("strong");
      strong.textContent = label;
      const span = document.createElement("span");
      span.textContent = String(valueText);
      item.appendChild(strong);
      item.appendChild(span);
      return item;
    }

    function renderProfileSection() {
      const raw = state.rawProfile;
      const intel = state.profileIntel;
      if (!raw || !intel || !els.profileSection) return;

      els.profileSection.hidden = false;
      if (els.analyticsDeck) els.analyticsDeck.hidden = false;
      if (els.mainContent) els.mainContent.classList.add("has-profile");

      if (els.profileAvatarWrap) {
        els.profileAvatarWrap.replaceChildren();
        const avatarUrl = safeUrl(raw.avatar_url);
        if (avatarUrl) {
          const img = document.createElement("img");
          img.className = "avatar";
          img.src = avatarUrl;
          img.alt = `Ảnh đại diện của ${intel.displayName || intel.username}`;
          els.profileAvatarWrap.appendChild(img);
        } else {
          const fallback = document.createElement("div");
          fallback.className = "avatar-fallback";
          const source = safeText(intel.displayName || intel.username, 16, "GH");
          fallback.textContent = source.slice(0, 2).toUpperCase();
          els.profileAvatarWrap.appendChild(fallback);
        }
      }

      if (els.profileName) {
        els.profileName.textContent = intel.displayName || intel.username || "GitHub User";
      }
      if (els.profileArchetype) {
        els.profileArchetype.textContent = intel.archetype || "Developer";
      }

      if (els.profileHandle) {
        els.profileHandle.replaceChildren();
        const handleText = `@${intel.username || raw.login || ""}`;
        const profileUrl = safeUrl(raw.html_url);
        if (profileUrl) {
          els.profileHandle.appendChild(createExternalLink(profileUrl, handleText));
        } else {
          els.profileHandle.textContent = handleText;
        }
        if (intel.accountType && intel.accountType !== "User") {
          const typeBadge = document.createElement("span");
          typeBadge.className = "badge badge-info";
          typeBadge.style.marginLeft = "8px";
          typeBadge.textContent = intel.accountType;
          els.profileHandle.appendChild(typeBadge);
        }
      }

      if (els.profileBio) {
        els.profileBio.textContent =
          intel.bio || "Chưa cập nhật giới thiệu công khai.";
      }

      if (els.profileMetaLinks) {
        els.profileMetaLinks.replaceChildren();
        const company = safeText(raw.company, 80, "");
        const location = safeText(raw.location, 80, "");
        const blogLabel = safeText(raw.blog, 80, "");
        const blogUrl = safeUrl(raw.blog);
        const twitter = safeText(raw.twitter_username, 40, "");

        if (company) {
          const s = document.createElement("span");
          s.textContent = `Tổ chức: ${company}`;
          els.profileMetaLinks.appendChild(s);
        }
        if (location) {
          const s = document.createElement("span");
          s.textContent = `Khu vực: ${location}`;
          els.profileMetaLinks.appendChild(s);
        }
        if (blogUrl) {
          els.profileMetaLinks.appendChild(
            createExternalLink(blogUrl, blogLabel || blogUrl)
          );
        }
        if (twitter) {
          const s = document.createElement("span");
          s.textContent = `X/Twitter: @${twitter}`;
          els.profileMetaLinks.appendChild(s);
        }
      }

      if (els.profileSummary) {
        els.profileSummary.textContent = intel.summary || "";
      }

      if (els.profileStats) {
        els.profileStats.replaceChildren();
        const stats = intel.stats || {};
        const joinDate = formatIsoDate(raw.created_at);
        const age = formatAccountAge(raw.created_at);
        const joinLabel = age ? `${joinDate} (${age})` : joinDate;

        els.profileStats.appendChild(
          createStatItem("Tổng repository", String(Number(stats.totalRepos) || 0))
        );
        els.profileStats.appendChild(
          createStatItem(
            "Gốc / Fork",
            `${Number(stats.originalRepos) || 0} / ${Number(stats.forkRepos) || 0}`
          )
        );
        els.profileStats.appendChild(
          createStatItem("Tổng Stars", String(Number(stats.totalStars) || 0))
        );
        els.profileStats.appendChild(
          createStatItem("Tổng Forks", String(Number(stats.totalForks) || 0))
        );
        els.profileStats.appendChild(
          createStatItem(
            "Hoạt động ≤90d",
            String(Number(stats.activeRepos90d) || 0)
          )
        );
        els.profileStats.appendChild(
          createStatItem(
            "Followers / Following",
            `${Number(raw.followers) || 0} / ${Number(raw.following) || 0}`
          )
        );
        els.profileStats.appendChild(createStatItem("Tham gia", joinLabel));
      }

      if (els.profileDomains) {
        els.profileDomains.replaceChildren();
        const domains = Array.isArray(intel.primaryDomains)
          ? intel.primaryDomains
          : [];
        if (domains.length === 0) {
          const empty = document.createElement("span");
          empty.className = "muted-text";
          empty.textContent = "Chưa có dữ liệu lĩnh vực chuyên môn.";
          els.profileDomains.appendChild(empty);
        } else {
          domains.forEach(function (d) {
            const pct = Math.max(0, Math.round((Number(d.share) || 0) * 100));
            const chip = document.createElement("span");
            chip.className = "skill";
            chip.textContent = `${d.domain} (${d.count} · ${pct}%)`;
            els.profileDomains.appendChild(chip);
          });
        }
      }

      if (els.profileLanguages) {
        els.profileLanguages.replaceChildren();
        const langs = Array.isArray(intel.topLanguages) ? intel.topLanguages : [];
        langs.slice(0, 8).forEach(function (l) {
          if (!l || !l.language) return;
          const active = state.criteria.language === l.language;
          const btn =
            LangIcons && typeof LangIcons.createLangBadge === "function"
              ? LangIcons.createLangBadge(l.language, {
                  size: 20,
                  asButton: true,
                  className: `lang-avatar-btn${active ? " is-active" : ""}`,
                  suffix: ` (${l.count})`,
                })
              : document.createElement("button");
          if (!LangIcons || typeof LangIcons.createLangBadge !== "function") {
            btn.type = "button";
            btn.className = `lang-avatar-btn${active ? " is-active" : ""}`;
            btn.textContent = `${l.language} (${l.count})`;
          }
          btn.setAttribute("data-lang-filter", l.language);
          btn.setAttribute("aria-pressed", active ? "true" : "false");
          btn.title = `Lọc repository viết bằng ${l.language}`;
          btn.addEventListener("click", function () {
            state.criteria.language =
              state.criteria.language === l.language ? "all" : l.language;
            state.currentPage = 1;
            syncFilterControlsFromCriteria();
            applyFiltersAndRender();
          });
          els.profileLanguages.appendChild(btn);
        });
      }

      if (els.profileTechStack) {
        els.profileTechStack.replaceChildren();
        const stack = Array.isArray(intel.topTechStack) ? intel.topTechStack : [];
        const langs = Array.isArray(intel.topLanguages) ? intel.topLanguages : [];
        stack.forEach(function (t) {
          const chip = document.createElement("span");
          chip.className = "skill skill-tech";
          chip.textContent = `${t.name} (${t.count})`;
          els.profileTechStack.appendChild(chip);
        });
        if (stack.length === 0 && langs.length > 0) {
          langs.forEach(function (l) {
            const chip = document.createElement("span");
            chip.className = "skill skill-tech";
            chip.textContent = `${l.language} (${l.count})`;
            els.profileTechStack.appendChild(chip);
          });
        }
      }

      if (els.profileStrengths) {
        els.profileStrengths.replaceChildren();
        const strengths = Array.isArray(intel.strengths) ? intel.strengths : [];
        strengths.forEach(function (item) {
          const li = document.createElement("li");
          li.textContent = item;
          els.profileStrengths.appendChild(li);
        });
      }

      if (els.profileFlagships) {
        els.profileFlagships.replaceChildren();
        const flagships = Array.isArray(intel.flagshipRepos)
          ? intel.flagshipRepos
          : [];
        flagships.forEach(function (repo) {
          const url = safeUrl(repo.html_url);
          const label = `${safeText(repo.name, 40, "repo")} (${repo.stars || 0}★)`;
          if (url) {
            els.profileFlagships.appendChild(
              createExternalLink(url, label, "flagship-chip")
            );
          } else {
            const span = document.createElement("span");
            span.className = "flagship-chip";
            span.textContent = label;
            els.profileFlagships.appendChild(span);
          }
        });
      }
    }

    function populateFilterSelects() {
      const repos = state.analyzedRepos;

      if (els.domainFilter) {
        const domainCounts = new Map();
        repos.forEach(function (r) {
          const d = r.domain || "Other";
          domainCounts.set(d, (domainCounts.get(d) || 0) + 1);
        });
        const sortedDomains = Array.from(domainCounts.entries()).sort(function (a, b) {
          return b[1] - a[1] || a[0].localeCompare(b[0]);
        });

        els.domainFilter.replaceChildren();
        const allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = `Tất cả lĩnh vực (${repos.length})`;
        els.domainFilter.appendChild(allOpt);

        sortedDomains.forEach(function (pair) {
          const opt = document.createElement("option");
          opt.value = pair[0];
          opt.textContent = `${pair[0]} (${pair[1]})`;
          els.domainFilter.appendChild(opt);
        });
        if (
          state.criteria.domain &&
          state.criteria.domain !== "all" &&
          !domainCounts.has(state.criteria.domain)
        ) {
          const staleOpt = document.createElement("option");
          staleOpt.value = state.criteria.domain;
          staleOpt.textContent = `${state.criteria.domain} (0)`;
          els.domainFilter.appendChild(staleOpt);
        }
        els.domainFilter.value = state.criteria.domain;
      }

      if (els.languageFilter) {
        const langCounts = new Map();
        let hasNoneLang = false;
        repos.forEach(function (r) {
          if (r.language) {
            langCounts.set(r.language, (langCounts.get(r.language) || 0) + 1);
          } else {
            hasNoneLang = true;
          }
        });
        const sortedLangs = Array.from(langCounts.entries()).sort(function (a, b) {
          return b[1] - a[1] || a[0].localeCompare(b[0]);
        });

        els.languageFilter.replaceChildren();
        const allOpt = document.createElement("option");
        allOpt.value = "all";
        allOpt.textContent = "Tất cả ngôn ngữ";
        els.languageFilter.appendChild(allOpt);

        sortedLangs.forEach(function (pair) {
          const opt = document.createElement("option");
          opt.value = pair[0];
          opt.textContent = `${pair[0]} (${pair[1]})`;
          els.languageFilter.appendChild(opt);
        });

        if (hasNoneLang) {
          const noneOpt = document.createElement("option");
          noneOpt.value = "(None)";
          noneOpt.textContent = "Không rõ ngôn ngữ";
          els.languageFilter.appendChild(noneOpt);
        }
        const hasSelectedLang =
          state.criteria.language === "all" ||
          (state.criteria.language === "(None)" && hasNoneLang) ||
          langCounts.has(state.criteria.language);
        if (state.criteria.language && !hasSelectedLang) {
          const staleLangOpt = document.createElement("option");
          staleLangOpt.value = state.criteria.language;
          staleLangOpt.textContent = `${state.criteria.language} (0)`;
          els.languageFilter.appendChild(staleLangOpt);
        }
        els.languageFilter.value = state.criteria.language;
      }
    }

    function syncFilterControlsFromCriteria() {
      document.querySelectorAll("[data-need]").forEach(function (btn) {
        const active = btn.getAttribute("data-need") === state.criteria.need;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      document.querySelectorAll("[data-lang-filter]").forEach(function (btn) {
        const active = btn.getAttribute("data-lang-filter") === state.criteria.language;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      if (els.domainFilter) els.domainFilter.value = state.criteria.domain;
      if (els.languageFilter) els.languageFilter.value = state.criteria.language;
      if (els.originFilter) els.originFilter.value = state.criteria.origin;
      if (els.sortSelect) els.sortSelect.value = state.criteria.sort;
      if (els.searchInput) els.searchInput.value = state.criteria.search;
    }

    function resetFilters() {
      state.criteria = { ...DEFAULT_CRITERIA };
      state.currentPage = 1;
      syncFilterControlsFromCriteria();
    }

    function updateNeedCounts() {
      if (!Analyzer || typeof Analyzer.filterAndSortRepos !== "function") return;
      const baseCriteria = {
        ...state.criteria,
        need: "all",
      };
      ["all", "learning", "use", "fork", "contribute"].forEach(function (needKey) {
        const countEl = document.querySelector(`[data-need-count="${needKey}"]`);
        if (!countEl) return;
        const count =
          needKey === "all"
            ? Analyzer.filterAndSortRepos(state.analyzedRepos, baseCriteria).length
            : Analyzer.filterAndSortRepos(state.analyzedRepos, {
                ...baseCriteria,
                need: needKey,
              }).length;
        countEl.textContent = String(count);
      });
    }

    function getEffectivePageSize(totalCount) {
      if (state.pageSizeMode === "all") return Infinity;
      if (state.pageSizeMode === "auto") {
        return totalCount > 200 ? 50 : Infinity;
      }
      const parsed = Number(state.pageSizeMode);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 50;
    }

    function syncViewModeControls() {
      const isTable = state.viewMode === "table";
      if (els.repoTable) {
        els.repoTable.classList.toggle("view-cards", !isTable);
        els.repoTable.classList.toggle("view-table", isTable);
      }
      if (els.repoTableWrapper) {
        els.repoTableWrapper.classList.toggle("is-table-mode", isTable);
      }
      if (els.viewCardsBtn) {
        els.viewCardsBtn.classList.toggle("is-active", !isTable);
        els.viewCardsBtn.setAttribute("aria-pressed", !isTable ? "true" : "false");
      }
      if (els.viewTableBtn) {
        els.viewTableBtn.classList.toggle("is-active", isTable);
        els.viewTableBtn.setAttribute("aria-pressed", isTable ? "true" : "false");
      }
    }

    function renderRepoTable() {
      if (!els.repoTableBody) return;
      els.repoTableBody.replaceChildren();
      syncViewModeControls();

      const filtered = state.filteredRepos;
      if (els.repoCount) {
        els.repoCount.textContent = `${filtered.length} repositories`;
      }

      if (els.reposSection) {
        els.reposSection.hidden = false;
      }

      const pageSize = getEffectivePageSize(filtered.length);
      const totalPages = Number.isFinite(pageSize)
        ? Math.max(1, Math.ceil(filtered.length / pageSize))
        : 1;
      if (state.currentPage > totalPages) state.currentPage = totalPages;
      if (state.currentPage < 1) state.currentPage = 1;

      const startIdx = Number.isFinite(pageSize)
        ? (state.currentPage - 1) * pageSize
        : 0;
      const pageItems = Number.isFinite(pageSize)
        ? filtered.slice(startIdx, startIdx + pageSize)
        : filtered;

      if (els.paginationBar) {
        const showPagination = filtered.length > 0 && totalPages > 1;
        els.paginationBar.hidden = !showPagination;
        if (showPagination) {
          const fromNum = startIdx + 1;
          const toNum = startIdx + pageItems.length;
          if (els.paginationSummary) {
            els.paginationSummary.textContent = `Hiển thị ${fromNum}–${toNum} / ${filtered.length} repositories`;
          }
          if (els.pageIndicator) {
            els.pageIndicator.textContent = `Trang ${state.currentPage} / ${totalPages}`;
          }
          if (els.prevPageBtn) {
            els.prevPageBtn.disabled = state.currentPage <= 1;
          }
          if (els.nextPageBtn) {
            els.nextPageBtn.disabled = state.currentPage >= totalPages;
          }
        }
      }

      if (filtered.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 7;
        td.className = "empty-row";
        td.textContent =
          state.analyzedRepos.length === 0
            ? "Tài khoản này chưa có repository công khai."
            : "Không có repository nào khớp bộ lọc hiện tại.";
        tr.appendChild(td);
        els.repoTableBody.appendChild(tr);
        return;
      }

      const activeNeed = state.criteria.need;

      pageItems.forEach(function (repo, idx) {
        const tr = document.createElement("tr");
        tr.setAttribute("data-testid", "repo-item");
        if (idx >= 12) {
          tr.className = "repo-row-deferred";
        }

        // Col 1: Repository (sticky row header)
        const nameTh = document.createElement("th");
        nameTh.scope = "row";

        const nameWrap = document.createElement("div");
        nameWrap.className = "repo-name-wrap";

        const titleRow = document.createElement("div");
        titleRow.className = "cell-badges";
        const repoUrl = safeUrl(repo.html_url);
        if (repoUrl) {
          titleRow.appendChild(createExternalLink(repoUrl, repo.name));
        } else {
          const nameSpan = document.createElement("span");
          nameSpan.textContent = repo.name;
          titleRow.appendChild(nameSpan);
        }

        const originBadge = document.createElement("span");
        originBadge.className = repo.fork ? "badge badge-fork" : "badge public";
        originBadge.textContent = repo.fork ? "Fork" : "Original";
        titleRow.appendChild(originBadge);

        if (repo.archived) {
          const archBadge = document.createElement("span");
          archBadge.className = "badge badge-archived";
          archBadge.textContent = "Lưu trữ (Archived)";
          titleRow.appendChild(archBadge);
        }

        if (repo.is_template) {
          const tplBadge = document.createElement("span");
          tplBadge.className = "badge badge-info";
          tplBadge.textContent = "Template";
          titleRow.appendChild(tplBadge);
        }

        nameWrap.appendChild(titleRow);

        const descInfo = normalizeDescription(repo.description);
        const descDiv = document.createElement("div");
        descDiv.className = descInfo.isEmpty
          ? "repo-desc-inline repo-desc-empty"
          : "repo-desc-inline";
        descDiv.textContent = safeText(descInfo.text, 130, "Chưa có mô tả");
        nameWrap.appendChild(descDiv);

        nameTh.appendChild(nameWrap);
        tr.appendChild(nameTh);

        // Col 2: Domain & Stack
        const domainTd = document.createElement("td");
        const domainWrap = document.createElement("div");
        domainWrap.className = "cell-badges";
        const domBadge = document.createElement("span");
        domBadge.className = "badge badge-info";
        domBadge.textContent = repo.domain || "Other";
        domainWrap.appendChild(domBadge);

        if (Array.isArray(repo.techStack)) {
          repo.techStack.slice(0, 3).forEach(function (tech) {
            const techBadge = document.createElement("span");
            techBadge.className = "badge";
            techBadge.textContent = tech;
            domainWrap.appendChild(techBadge);
          });
        }
        domainTd.appendChild(domainWrap);
        tr.appendChild(domainTd);

        // Col 3: Language with SVG avatar thumbnail
        const langTd = document.createElement("td");
        if (repo.language) {
          const cleanLang = safeText(repo.language, 48, "-");
          if (LangIcons && typeof LangIcons.createLangBadge === "function") {
            langTd.appendChild(LangIcons.createLangBadge(cleanLang, { size: 20 }));
          } else {
            langTd.textContent = cleanLang;
          }
        } else {
          langTd.textContent = "-";
        }
        tr.appendChild(langTd);

        // Col 4: Capabilities & Strengths
        const strengthTd = document.createElement("td");
        const strengthWrap = document.createElement("div");
        strengthWrap.className = "cell-badges";
        const strengths = Array.isArray(repo.strengths) ? repo.strengths : [];
        strengths.slice(0, 2).forEach(function (st) {
          const sBadge = document.createElement("span");
          const tone =
            st.tone === "positive" || st.tone === "warning" ? st.tone : "info";
          sBadge.className = `badge badge-${tone}`;
          sBadge.textContent = st.label;
          strengthWrap.appendChild(sBadge);
        });
        strengthTd.appendChild(strengthWrap);

        if (
          activeNeed !== "all" &&
          repo.needReasons &&
          Array.isArray(repo.needReasons[activeNeed]) &&
          repo.needReasons[activeNeed].length > 0
        ) {
          const reasonDiv = document.createElement("div");
          reasonDiv.className = "need-reason-line";
          const score =
            repo.needScores && typeof repo.needScores[activeNeed] === "number"
              ? repo.needScores[activeNeed]
              : 0;
          reasonDiv.textContent = `${score}% · ${repo.needReasons[activeNeed][0]}`;
          strengthTd.appendChild(reasonDiv);
        }
        tr.appendChild(strengthTd);

        // Col 5: Stars / Forks
        const metricsTd = document.createElement("td");
        metricsTd.textContent = `${Number(repo.stargazers_count) || 0} ★ / ${Number(repo.forks_count) || 0} ⑂`;
        tr.appendChild(metricsTd);

        // Col 6: Updated
        const updatedTd = document.createElement("td");
        updatedTd.textContent = formatIsoDate(repo.pushed_at || repo.updated_at);
        tr.appendChild(updatedTd);

        // Col 7: Inspect button
        const actionTd = document.createElement("td");
        const inspectBtn = document.createElement("button");
        inspectBtn.type = "button";
        inspectBtn.className = "btn-secondary";
        inspectBtn.setAttribute("data-testid", "inspect-repo-btn");
        inspectBtn.setAttribute(
          "aria-label",
          `Xem chi tiết repository ${repo.name}`
        );
        inspectBtn.textContent = "Xem chi tiết";
        inspectBtn.addEventListener("click", function () {
          openRepoDrawer(repo);
        });
        actionTd.appendChild(inspectBtn);
        tr.appendChild(actionTd);

        els.repoTableBody.appendChild(tr);
      });
    }

    function syncGraphModeControls() {
      const isArch = state.graphViewMode === "arch";
      if (els.graphModeNetworkBtn) {
        els.graphModeNetworkBtn.classList.toggle("is-active", !isArch);
        els.graphModeNetworkBtn.setAttribute("aria-pressed", !isArch ? "true" : "false");
      }
      if (els.graphModeArchBtn) {
        els.graphModeArchBtn.classList.toggle("is-active", isArch);
        els.graphModeArchBtn.setAttribute("aria-pressed", isArch ? "true" : "false");
      }
    }

    function renderGraph() {
      syncGraphModeControls();
      if (!els.knowledgeGraph) return;

      const callbacks = {
        profile: state.profileIntel || state.rawProfile,
        analyzedRepos: state.analyzedRepos,
        filteredRepos: state.filteredRepos,
        onSelectDomain: function (domainName) {
          if (!els.domainFilter) return;
          const exists = Array.from(els.domainFilter.options).some(function (o) {
            return o.value === domainName;
          });
          if (!exists) return;
          state.criteria.domain =
            state.criteria.domain === domainName ? "all" : domainName;
          state.currentPage = 1;
          syncFilterControlsFromCriteria();
          applyFiltersAndRender();
        },
        onSelectLanguage: function (langName) {
          if (!els.languageFilter) return;
          const exists = Array.from(els.languageFilter.options).some(function (o) {
            return o.value === langName;
          });
          if (!exists) return;
          state.criteria.language =
            state.criteria.language === langName ? "all" : langName;
          state.currentPage = 1;
          syncFilterControlsFromCriteria();
          applyFiltersAndRender();
        },
        onSelectRepo: function (repo) {
          if (repo) openRepoDrawer(repo);
        },
      };

      if (state.graphViewMode === "arch" && ArchMap && typeof ArchMap.renderArchMap === "function") {
        if (Graph && typeof Graph.destroyGraph === "function") {
          Graph.destroyGraph();
        }
        const archResult = ArchMap.renderArchMap(els.knowledgeGraph, callbacks);
        activeArchSvg = archResult && archResult.svg ? archResult.svg : null;
        return;
      }

      activeArchSvg = null;
      if (!Graph) return;
      Graph.renderKnowledgeGraph(els.knowledgeGraph, callbacks);
    }

    function getExportableArchSvg() {
      if (activeArchSvg) return activeArchSvg;
      if (!ArchMap || typeof ArchMap.renderArchMap !== "function") return null;
      const scratch = document.createElement("div");
      const res = ArchMap.renderArchMap(scratch, {
        profile: state.profileIntel || state.rawProfile,
        analyzedRepos: state.analyzedRepos,
        filteredRepos: state.filteredRepos,
      });
      return res && res.svg ? res.svg : null;
    }

    function applyFiltersAndRender() {
      if (!Analyzer) return;
      state.filteredRepos = Analyzer.filterAndSortRepos(
        state.analyzedRepos,
        state.criteria
      );
      updateNeedCounts();
      renderRepoTable();
      renderGraph();
    }

    function hasUnsafeHtmlAttr(attrStr) {
      const raw = String(attrStr || "");
      return (
        /\bon[a-z]+\s*=/i.test(raw) ||
        /(?:javascript|vbscript|data)\s*:/i.test(raw)
      );
    }

    function extractHtmlAttr(attrStr, attrName) {
      const raw = String(attrStr || "");
      const re = new RegExp(
        `(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
        "i"
      );
      const m = raw.match(re);
      if (!m) return "";
      return (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] || "").trim();
    }

    function appendInlineMarkdown(parent, text, depth) {
      const src = String(text || "");
      const curDepth = Number.isFinite(depth) ? depth : 0;
      if (!src) return;
      if (curDepth >= 6) {
        parent.appendChild(document.createTextNode(src));
        return;
      }

      const urlBody = "(?:[^()\\s]|\\([^()\\s]*\\))+";
      const tokenRe = new RegExp(
        `(\\[!\\[[^\\]]*\\]\\(${urlBody}\\)\\]\\(${urlBody}\\)|!\\[[^\\]]*\\]\\(${urlBody}\\)|\\[[^\\]]+\\]\\(${urlBody}\\)|\`[^\`]+\`|\\*\\*[^*]+\\*\\*|\\*[^*\\s][^*]*?\\*|<!--[\\s\\S]*?-->|<br\\s*\\/?>|<img\\b[^>]*>|<a\\b[^>]*>[\\s\\S]*?<\\/a>|<(?:strong|b|em|i|del|s|kbd|code|sup|sub|span)\\b[^>]*>[\\s\\S]*?<\\/(?:strong|b|em|i|del|s|kbd|code|sup|sub|span)>)`,
        "gi"
      );
      const linkedBadgeRe = new RegExp(
        `^\\[!\\[([^\\]]*)\\]\\(${urlBody}\\)\\]\\((${urlBody})\\)$`
      );
      const plainLinkRe = new RegExp(`^\\[([^\\]]+)\\]\\((${urlBody})\\)$`);
      let lastIndex = 0;
      let match;

      while ((match = tokenRe.exec(src)) !== null) {
        if (match.index > lastIndex) {
          parent.appendChild(
            document.createTextNode(src.slice(lastIndex, match.index))
          );
        }
        const token = match[0];
        const lowerToken = token.toLowerCase();

        if (token.startsWith("<!--")) {
          // Strip benign HTML comment without emitting literal syntax
        } else if (/^<br\s*\/?>$/i.test(token)) {
          parent.appendChild(document.createElement("br"));
        } else if (lowerToken.startsWith("<img")) {
          const imgMatch = token.match(/^<img\b([^>]*)>$/i);
          const attrs = imgMatch ? imgMatch[1] : "";
          const imgSrc = !hasUnsafeHtmlAttr(attrs)
            ? safeUrl(extractHtmlAttr(attrs, "src"))
            : "";
          if (imgSrc) {
            const alt = safeText(extractHtmlAttr(attrs, "alt"), 48, "hình ảnh");
            const span = document.createElement("span");
            span.className = "muted-text";
            span.textContent = `[Ảnh: ${alt}]`;
            parent.appendChild(span);
          } else {
            // Preserve malicious/invalid img payloads as literal harmless plain text
            parent.appendChild(document.createTextNode(token));
          }
        } else if (lowerToken.startsWith("<a")) {
          const aMatch = token.match(/^<a\b([^>]*)>([\s\S]*?)<\/a>$/i);
          if (aMatch && !hasUnsafeHtmlAttr(aMatch[1])) {
            const href = safeUrl(extractHtmlAttr(aMatch[1], "href"));
            if (href) {
              const link = document.createElement("a");
              link.href = href;
              link.target = "_blank";
              link.rel = "noopener noreferrer";
              appendInlineMarkdown(link, aMatch[2], curDepth + 1);
              parent.appendChild(link);
            } else {
              appendInlineMarkdown(parent, aMatch[2], curDepth + 1);
            }
          } else {
            parent.appendChild(document.createTextNode(token));
          }
        } else if (token.startsWith("<")) {
          const tagMatch = token.match(
            /^<(strong|b|em|i|del|s|kbd|code|sup|sub|span)\b([^>]*)>([\s\S]*?)<\/\1>$/i
          );
          if (tagMatch && !hasUnsafeHtmlAttr(tagMatch[2])) {
            const rawTag = tagMatch[1].toLowerCase();
            const tagMap = { b: "strong", i: "em", s: "del" };
            const domTag = tagMap[rawTag] || rawTag;
            const el = document.createElement(domTag);
            if (domTag === "code" || domTag === "kbd") {
              el.textContent = tagMatch[3];
            } else {
              appendInlineMarkdown(el, tagMatch[3], curDepth + 1);
            }
            parent.appendChild(el);
          } else {
            parent.appendChild(document.createTextNode(token));
          }
        } else if (token.startsWith("[![")) {
          // Render linked badges as external link to outer URL with safe plain-text label (never <img>)
          const badgeMatch = token.match(linkedBadgeRe);
          if (badgeMatch) {
            const alt = badgeMatch[1] ? badgeMatch[1].trim() : "";
            const label = `[Ảnh: ${alt || "badge"}]`;
            const href = safeUrl(badgeMatch[2]);
            if (href) {
              parent.appendChild(createExternalLink(href, label));
            } else {
              const span = document.createElement("span");
              span.className = "muted-text";
              span.textContent = label;
              parent.appendChild(span);
            }
          } else {
            parent.appendChild(document.createTextNode(token));
          }
        } else if (token.startsWith("![")) {
          // Never create <img> from untrusted README markdown
          const altMatch = token.match(/^!\[([^\]]*)\]/);
          const alt = altMatch && altMatch[1] ? altMatch[1] : "hình ảnh";
          const span = document.createElement("span");
          span.className = "muted-text";
          span.textContent = `[Ảnh: ${alt}]`;
          parent.appendChild(span);
        } else if (token.startsWith("[")) {
          const linkMatch = token.match(plainLinkRe);
          if (linkMatch) {
            const label = linkMatch[1];
            const href = safeUrl(linkMatch[2]);
            if (href) {
              parent.appendChild(createExternalLink(href, label));
            } else {
              parent.appendChild(document.createTextNode(label));
            }
          } else {
            parent.appendChild(document.createTextNode(token));
          }
        } else if (token.startsWith("`")) {
          const code = document.createElement("code");
          code.textContent = token.slice(1, -1);
          parent.appendChild(code);
        } else if (token.startsWith("**")) {
          const strong = document.createElement("strong");
          appendInlineMarkdown(strong, token.slice(2, -2), curDepth + 1);
          parent.appendChild(strong);
        } else if (token.startsWith("*")) {
          const em = document.createElement("em");
          appendInlineMarkdown(em, token.slice(1, -1), curDepth + 1);
          parent.appendChild(em);
        }
        lastIndex = tokenRe.lastIndex;
      }

      if (lastIndex < src.length) {
        parent.appendChild(document.createTextNode(src.slice(lastIndex)));
      }
    }

    function splitTableRow(line) {
      let trimmed = String(line || "").trim();
      if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
      if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
      return trimmed.split("|").map(function (cell) {
        return cell.trim();
      });
    }

    function renderMarkdownSafeDom(container, markdownText) {
      if (!container) return;
      container.replaceChildren();

      const normalized = String(markdownText || "").replace(/\r\n?/g, "\n");
      if (!normalized.trim()) {
        const empty = document.createElement("p");
        empty.className = "muted-text";
        empty.textContent = "Repository này chưa có tệp README.";
        container.appendChild(empty);
        return;
      }

      const lines = normalized.split("\n");
      let idx = 0;
      let renderedBlocks = 0;
      let centerDepth = 0;
      const targetStack = [container];

      function activeTarget() {
        return targetStack[targetStack.length - 1];
      }

      function applyCenterIfNeeded(el, attrs) {
        const align = extractHtmlAttr(attrs, "align").toLowerCase();
        if (align === "center" || (align !== "left" && align !== "right" && centerDepth > 0)) {
          el.classList.add("readme-align-center");
        }
      }

      while (idx < lines.length && renderedBlocks < 250) {
        const line = lines[idx];
        const trimmed = line.trim();

        if (!trimmed) {
          idx += 1;
          continue;
        }

        if (trimmed.startsWith("```")) {
          idx += 1;
          const codeLines = [];
          while (idx < lines.length && !lines[idx].trim().startsWith("```")) {
            codeLines.push(lines[idx]);
            idx += 1;
          }
          if (idx < lines.length) idx += 1;
          const pre = document.createElement("pre");
          const code = document.createElement("code");
          code.textContent = codeLines.join("\n");
          pre.appendChild(code);
          activeTarget().appendChild(pre);
          renderedBlocks += 1;
          continue;
        }

        // Skip multi-line HTML comments outside code blocks
        if (trimmed.startsWith("<!--")) {
          while (idx < lines.length && !lines[idx].includes("-->")) {
            idx += 1;
          }
          idx += 1;
          continue;
        }

        // Horizontal rule (Markdown or safe <hr>)
        if (/^(?:---+|\*\*\*+|___+|<hr\b[^>]*\/?>)$/i.test(trimmed) && !hasUnsafeHtmlAttr(trimmed)) {
          const hr = document.createElement("hr");
          hr.className = "readme-hr";
          activeTarget().appendChild(hr);
          renderedBlocks += 1;
          idx += 1;
          continue;
        }

        // Safe <details> / </details> / <summary>
        const detailsOpen = trimmed.match(/^<details\b([^>]*)>$/i);
        if (detailsOpen && !hasUnsafeHtmlAttr(detailsOpen[1])) {
          const detailsEl = document.createElement("details");
          if (/\bopen\b/i.test(detailsOpen[1])) {
            detailsEl.open = true;
          }
          activeTarget().appendChild(detailsEl);
          targetStack.push(detailsEl);
          idx += 1;
          continue;
        }

        if (/^<\/details>$/i.test(trimmed)) {
          if (targetStack.length > 1) targetStack.pop();
          idx += 1;
          continue;
        }

        const summaryMatch = trimmed.match(/^<summary\b([^>]*)>([\s\S]*?)<\/summary>$/i);
        if (summaryMatch && !hasUnsafeHtmlAttr(summaryMatch[1])) {
          const sumEl = document.createElement("summary");
          appendInlineMarkdown(sumEl, summaryMatch[2], 0);
          activeTarget().appendChild(sumEl);
          renderedBlocks += 1;
          idx += 1;
          continue;
        }

        // Safe <div [align="center"]> / </div> / <center> wrappers
        const divOpenOnly = trimmed.match(/^<(div|center)\b([^>]*)>$/i);
        if (divOpenOnly && !hasUnsafeHtmlAttr(divOpenOnly[2])) {
          const alignVal =
            divOpenOnly[1].toLowerCase() === "center"
              ? "center"
              : extractHtmlAttr(divOpenOnly[2], "align").toLowerCase();
          if (alignVal === "center") centerDepth += 1;
          idx += 1;
          continue;
        }

        if (/^<\/(?:div|center|ul|ol)>$/i.test(trimmed)) {
          if (/^<\/center>$/i.test(trimmed) || centerDepth > 0) {
            if (/^<\/(?:div|center)>$/i.test(trimmed) && centerDepth > 0) {
              centerDepth -= 1;
            }
          }
          idx += 1;
          continue;
        }

        if (/^<(?:ul|ol)\b([^>]*)>$/i.test(trimmed) && !hasUnsafeHtmlAttr(trimmed)) {
          idx += 1;
          continue;
        }

        // Inline <div> or <center> single line: <div align="center">Content</div>
        const inlineDivMatch = trimmed.match(/^<(div|center)\b([^>]*)>([\s\S]*?)<\/\1>$/i);
        if (inlineDivMatch && !hasUnsafeHtmlAttr(inlineDivMatch[2])) {
          const p = document.createElement("p");
          if (
            inlineDivMatch[1].toLowerCase() === "center" ||
            extractHtmlAttr(inlineDivMatch[2], "align").toLowerCase() === "center" ||
            centerDepth > 0
          ) {
            p.classList.add("readme-align-center");
          }
          appendInlineMarkdown(p, inlineDivMatch[3], 0);
          activeTarget().appendChild(p);
          renderedBlocks += 1;
          idx += 1;
          continue;
        }

        // Single-line HTML heading <h1..h6 ...>...</h1..h6>
        const htmlHeadingMatch = trimmed.match(/^<h([1-6])\b([^>]*)>([\s\S]*?)<\/h\1>$/i);
        if (htmlHeadingMatch && !hasUnsafeHtmlAttr(htmlHeadingMatch[2])) {
          const level = Math.min(5, Number(htmlHeadingMatch[1]) + 2);
          const heading = document.createElement(`h${level}`);
          applyCenterIfNeeded(heading, htmlHeadingMatch[2]);
          appendInlineMarkdown(heading, htmlHeadingMatch[3], 0);
          activeTarget().appendChild(heading);
          renderedBlocks += 1;
          idx += 1;
          continue;
        }

        // HTML <li>...</li>
        if (/^<li\b/i.test(trimmed)) {
          const ul = document.createElement("ul");
          while (idx < lines.length && /^<li\b/i.test(lines[idx].trim())) {
            const liLine = lines[idx].trim();
            const liMatch = liLine.match(/^<li\b([^>]*)>([\s\S]*?)<\/li>$/i);
            if (!liMatch || hasUnsafeHtmlAttr(liMatch[1])) break;
            const li = document.createElement("li");
            appendInlineMarkdown(li, liMatch[2], 0);
            ul.appendChild(li);
            idx += 1;
          }
          if (ul.children.length > 0) {
            activeTarget().appendChild(ul);
            renderedBlocks += 1;
            continue;
          }
        }

        // Safe <p ...>...</p> (single line, multiple consecutive <p> on one line, or multi-line <p>...</p>)
        if (/^<p\b/i.test(trimmed)) {
          let buf = trimmed;
          let probe = idx + 1;
          while (
            probe < lines.length &&
            probe - idx < 20 &&
            !/<\/p>\s*$/i.test(buf) &&
            !hasUnsafeHtmlAttr(buf)
          ) {
            const nextTrimmed = lines[probe].trim();
            if (!nextTrimmed) break;
            buf += " " + nextTrimmed;
            probe += 1;
          }
          const pBlocks = [];
          const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
          let lastEnd = 0;
          let pm;
          let allSafe = true;
          while ((pm = pRe.exec(buf)) !== null) {
            if (buf.slice(lastEnd, pm.index).trim()) {
              allSafe = false;
              break;
            }
            if (hasUnsafeHtmlAttr(pm[1])) {
              allSafe = false;
              break;
            }
            pBlocks.push({ attrs: pm[1], body: pm[2] });
            lastEnd = pRe.lastIndex;
          }
          if (allSafe && pBlocks.length > 0 && !buf.slice(lastEnd).trim()) {
            pBlocks.forEach(function (blk) {
              const p = document.createElement("p");
              applyCenterIfNeeded(p, blk.attrs);
              appendInlineMarkdown(p, blk.body, 0);
              activeTarget().appendChild(p);
              renderedBlocks += 1;
            });
            idx = probe;
            continue;
          }
        }

        // GFM pipe table
        if (
          trimmed.includes("|") &&
          idx + 1 < lines.length &&
          /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[idx + 1].trim())
        ) {
          const headerCells = splitTableRow(trimmed);
          const wrap = document.createElement("div");
          wrap.className = "readme-table-wrap";
          const table = document.createElement("table");
          table.className = "readme-table";
          const thead = document.createElement("thead");
          const headTr = document.createElement("tr");
          headerCells.forEach(function (cell) {
            const th = document.createElement("th");
            appendInlineMarkdown(th, cell, 0);
            headTr.appendChild(th);
          });
          thead.appendChild(headTr);
          table.appendChild(thead);

          const tbody = document.createElement("tbody");
          idx += 2;
          while (idx < lines.length) {
            const rowTrimmed = lines[idx].trim();
            if (!rowTrimmed || !rowTrimmed.includes("|") || rowTrimmed.startsWith("```")) {
              break;
            }
            const cells = splitTableRow(rowTrimmed);
            const tr = document.createElement("tr");
            cells.forEach(function (cell) {
              const td = document.createElement("td");
              appendInlineMarkdown(td, cell, 0);
              tr.appendChild(td);
            });
            tbody.appendChild(tr);
            idx += 1;
          }
          table.appendChild(tbody);
          wrap.appendChild(table);
          activeTarget().appendChild(wrap);
          renderedBlocks += 1;
          continue;
        }

        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
          const level = Math.min(5, headingMatch[1].length + 2);
          const heading = document.createElement(`h${level}`);
          if (centerDepth > 0) heading.classList.add("readme-align-center");
          appendInlineMarkdown(heading, headingMatch[2], 0);
          activeTarget().appendChild(heading);
          renderedBlocks += 1;
          idx += 1;
          continue;
        }

        if (trimmed.startsWith(">")) {
          const bq = document.createElement("blockquote");
          const quoteLines = [];
          while (idx < lines.length && lines[idx].trim().startsWith(">")) {
            quoteLines.push(lines[idx].trim().replace(/^>\s?/, ""));
            idx += 1;
          }
          appendInlineMarkdown(bq, quoteLines.join(" "), 0);
          activeTarget().appendChild(bq);
          renderedBlocks += 1;
          continue;
        }

        if (/^[-*+]\s+/.test(trimmed)) {
          const ul = document.createElement("ul");
          while (idx < lines.length && /^[-*+]\s+/.test(lines[idx].trim())) {
            const li = document.createElement("li");
            appendInlineMarkdown(li, lines[idx].trim().replace(/^[-*+]\s+/, ""), 0);
            ul.appendChild(li);
            idx += 1;
          }
          activeTarget().appendChild(ul);
          renderedBlocks += 1;
          continue;
        }

        if (/^\d+\.\s+/.test(trimmed)) {
          const ol = document.createElement("ol");
          while (idx < lines.length && /^\d+\.\s+/.test(lines[idx].trim())) {
            const li = document.createElement("li");
            appendInlineMarkdown(li, lines[idx].trim().replace(/^\d+\.\s+/, ""), 0);
            ol.appendChild(li);
            idx += 1;
          }
          activeTarget().appendChild(ol);
          renderedBlocks += 1;
          continue;
        }

        const paraLines = [];
        while (idx < lines.length) {
          const cur = lines[idx].trim();
          if (
            !cur ||
            cur.startsWith("```") ||
            cur.startsWith("<!--") ||
            /^<p\b/i.test(cur) ||
            /^<\/?(?:div|center|details|summary|h[1-6]|hr|ul|ol|li)\b/i.test(cur) ||
            /^(?:---+|\*\*\*+|___+)$/.test(cur) ||
            /^#{1,6}\s+/.test(cur) ||
            cur.startsWith(">") ||
            /^[-*+]\s+/.test(cur) ||
            /^\d+\.\s+/.test(cur)
          ) {
            break;
          }
          paraLines.push(cur);
          idx += 1;
        }
        const p = document.createElement("p");
        if (centerDepth > 0) p.classList.add("readme-align-center");
        appendInlineMarkdown(p, paraLines.join(" "), 0);
        activeTarget().appendChild(p);
        renderedBlocks += 1;
      }
    }

    function renderDrawerAnalysis(repo) {
      if (els.drawerLangAvatar) {
        els.drawerLangAvatar.replaceChildren();
        if (LangIcons && typeof LangIcons.createLangAvatar === "function") {
          els.drawerLangAvatar.appendChild(
            LangIcons.createLangAvatar(repo.language || "(None)", 36)
          );
        }
      }
      if (els.drawerTitle) {
        els.drawerTitle.textContent = repo.name || "Chi tiết Repository";
      }
      if (els.drawerMeta) {
        const updated = formatIsoDate(repo.pushed_at || repo.updated_at);
        els.drawerMeta.textContent = `${repo.domain || "Other"} · ${repo.language || "Không rõ ngôn ngữ"} · ${Number(repo.stargazers_count) || 0} ★ · ${Number(repo.forks_count) || 0} Forks · Cập nhật ${updated}`;
      }

      if (els.drawerBadges) {
        els.drawerBadges.replaceChildren();
        const badges = [
          { text: repo.fork ? "Fork" : "Original", cls: repo.fork ? "badge-fork" : "badge-positive" },
          { text: `Hoạt động: ${repo.activityLevel || "dormant"}`, cls: "badge-info" },
        ];
        if (repo.archived) badges.push({ text: "Lưu trữ (Archived)", cls: "badge-archived" });
        if (repo.is_template) badges.push({ text: "Template", cls: "badge-info" });
        if (repo.license && (repo.license.spdx_id || repo.license.name)) {
          badges.push({ text: `License: ${repo.license.spdx_id || repo.license.name}`, cls: "badge-positive" });
        }
        if (repo.has_pages) badges.push({ text: "GitHub Pages", cls: "badge-positive" });

        badges.forEach(function (b) {
          const span = document.createElement("span");
          span.className = `badge ${b.cls}`;
          span.textContent = b.text;
          els.drawerBadges.appendChild(span);
        });

        if (Array.isArray(repo.techStack)) {
          repo.techStack.forEach(function (tech) {
            const span = document.createElement("span");
            span.className = "badge";
            span.textContent = tech;
            els.drawerBadges.appendChild(span);
          });
        }
      }

      if (els.drawerDescription) {
        const descInfo = normalizeDescription(repo.description);
        els.drawerDescription.textContent = descInfo.text;
        els.drawerDescription.classList.toggle("muted-text", descInfo.isEmpty);
      }

      if (els.drawerLinks) {
        els.drawerLinks.replaceChildren();
        const repoUrl = safeUrl(repo.html_url);
        const homepageUrl = safeUrl(repo.homepage);
        if (repoUrl) {
          els.drawerLinks.appendChild(
            createExternalLink(repoUrl, "Mở trên GitHub", "btn-secondary")
          );
        }
        if (homepageUrl) {
          els.drawerLinks.appendChild(
            createExternalLink(homepageUrl, "Demo / Trang chủ", "btn-secondary")
          );
        }
        if (ArchMap && typeof ArchMap.buildRepoArchifySpec === "function") {
          const archBtn = document.createElement("button");
          archBtn.type = "button";
          archBtn.id = "exportArchifyJsonBtn";
          archBtn.setAttribute("data-testid", "export-archify-json-btn");
          archBtn.className = "btn-secondary";
          archBtn.textContent = "Xuất Archify JSON";
          archBtn.addEventListener("click", function () {
            const enrichment = state.enrichmentsByKey.get(getRepoKey(repo)) || null;
            const spec = ArchMap.buildRepoArchifySpec(repo, { enrichment });
            const safeSlug = String(repo.name || "repo")
              .toLowerCase()
              .replace(/[^a-z0-9._-]+/g, "-")
              .replace(/^-+|-+$/g, "") || "repo";
            const blob = new Blob([JSON.stringify(spec, null, 2)], {
              type: "application/json;charset=utf-8",
            });
            const blobUrl = URL.createObjectURL(blob);
            const dl = document.createElement("a");
            dl.href = blobUrl;
            dl.download = `${safeSlug}.architecture.json`;
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(function () {
              URL.revokeObjectURL(blobUrl);
            }, 1500);
          });
          els.drawerLinks.appendChild(archBtn);
        }
      }

      if (els.drawerCapabilities) {
        els.drawerCapabilities.replaceChildren();
        const caps = Array.isArray(repo.capabilities) ? repo.capabilities : [];
        caps.forEach(function (cap) {
          const li = document.createElement("li");
          li.textContent = cap;
          els.drawerCapabilities.appendChild(li);
        });
      }

      if (els.drawerStrengths) {
        els.drawerStrengths.replaceChildren();
        const strengths = Array.isArray(repo.strengths) ? repo.strengths : [];
        strengths.forEach(function (st) {
          const span = document.createElement("span");
          const tone =
            st.tone === "positive" || st.tone === "warning" ? st.tone : "info";
          span.className = `badge badge-${tone}`;
          span.textContent = `${st.label}: ${st.detail}`;
          els.drawerStrengths.appendChild(span);
        });
      }

      if (els.drawerNeedScores) {
        els.drawerNeedScores.replaceChildren();
        const needMeta = (Analyzer && Analyzer.NEED_META) || {};
        const needScores = repo.needScores || {};
        const needReasons = repo.needReasons || {};
        ["learning", "use", "fork", "contribute"].forEach(function (needKey) {
          const card = document.createElement("div");
          card.className = "need-score-card";

          const head = document.createElement("div");
          head.className = "need-score-head";
          const title = document.createElement("span");
          title.textContent =
            (needMeta[needKey] && needMeta[needKey].label) || needKey;
          const scoreSpan = document.createElement("span");
          const rawVal = Number(needScores[needKey]);
          const val = Number.isFinite(rawVal)
            ? Math.max(0, Math.min(100, rawVal))
            : 0;
          scoreSpan.textContent = `${val}/100`;
          head.appendChild(title);
          head.appendChild(scoreSpan);
          card.appendChild(head);

          const track = document.createElement("div");
          track.className = "need-score-bar-track";
          const fill = document.createElement("div");
          fill.className = "need-score-bar-fill";
          fill.style.width = `${val}%`;
          track.appendChild(fill);
          card.appendChild(track);

          const reasons = Array.isArray(needReasons[needKey])
            ? needReasons[needKey]
            : [];
          if (reasons.length > 0) {
            const ul = document.createElement("ul");
            ul.className = "need-score-reasons";
            reasons.forEach(function (r) {
              const li = document.createElement("li");
              li.textContent = r;
              ul.appendChild(li);
            });
            card.appendChild(ul);
          }
          els.drawerNeedScores.appendChild(card);
        });
      }
    }

    function renderDrawerLanguages(languagesObj) {
      if (!els.drawerLanguages) return;
      els.drawerLanguages.replaceChildren();
      const entries = Object.entries(languagesObj || {}).filter(function (pair) {
        return typeof pair[1] === "number" && Number.isFinite(pair[1]) && pair[1] > 0;
      });
      const total = entries.reduce(function (sum, pair) {
        return sum + pair[1];
      }, 0);

      if (entries.length === 0 || total <= 0) {
        const span = document.createElement("span");
        span.className = "muted-text";
        span.textContent = "Chưa có thống kê ngôn ngữ chi tiết.";
        els.drawerLanguages.appendChild(span);
        return;
      }

      entries
        .sort(function (a, b) {
          return b[1] - a[1];
        })
        .forEach(function (pair) {
          const pct = ((pair[1] / total) * 100).toFixed(1);
          if (LangIcons && typeof LangIcons.createLangBadge === "function") {
            els.drawerLanguages.appendChild(
              LangIcons.createLangBadge(pair[0], {
                size: 18,
                className: "badge badge-info lang-chip-badge",
                suffix: ` · ${pct}%`,
              })
            );
          } else {
            const chip = document.createElement("span");
            chip.className = "badge badge-info";
            chip.textContent = `${pair[0]} · ${pct}%`;
            els.drawerLanguages.appendChild(chip);
          }
        });
    }

    async function openRepoDrawer(repo) {
      if (!repo || !els.repoDrawer) return;
      const requestId = ++state.drawerRequestId;
      const repoKey = getRepoKey(repo);
      state.activeRepoKey = repoKey;

      const analyzedIdx = state.analyzedRepos.findIndex(function (item) {
        return getRepoKey(item) === repoKey;
      });
      let currentRepo = analyzedIdx >= 0 ? state.analyzedRepos[analyzedIdx] : repo;
      const cachedEnrichment = state.enrichmentsByKey.get(repoKey);

      if (
        cachedEnrichment &&
        Analyzer &&
        typeof Analyzer.analyzeRepoCapabilities === "function"
      ) {
        currentRepo = Analyzer.analyzeRepoCapabilities(
          currentRepo,
          cachedEnrichment.readmeText || ""
        );
        if (analyzedIdx >= 0) {
          state.analyzedRepos[analyzedIdx] = currentRepo;
        }
      }

      renderDrawerAnalysis(currentRepo);

      if (cachedEnrichment) {
        renderDrawerLanguages(cachedEnrichment.languages);
        renderMarkdownSafeDom(els.drawerReadme, cachedEnrichment.readmeText);
      } else {
        if (els.drawerLanguages) {
          els.drawerLanguages.replaceChildren();
          const loadingLang = document.createElement("span");
          loadingLang.className = "muted-text";
          loadingLang.textContent = "Đang tải phân bổ ngôn ngữ...";
          els.drawerLanguages.appendChild(loadingLang);
        }
        if (els.drawerReadme) {
          els.drawerReadme.replaceChildren();
          const loadingReadme = document.createElement("p");
          loadingReadme.className = "muted-text";
          loadingReadme.textContent = "Đang tải README...";
          els.drawerReadme.appendChild(loadingReadme);
        }
      }

      if (typeof els.repoDrawer.showPopover === "function") {
        if (!els.repoDrawer.matches(":popover-open")) {
          els.repoDrawer.showPopover();
        }
      } else if (!els.repoDrawer.open) {
        if (typeof els.repoDrawer.show === "function") {
          els.repoDrawer.show();
        } else {
          els.repoDrawer.setAttribute("open", "");
        }
      }
      syncDrawerBodyState(true);

      if (cachedEnrichment || !GitHubApi) return;

      const ownerLogin =
        (repo.owner && repo.owner.login) ||
        (state.profileIntel && state.profileIntel.username) ||
        (state.rawProfile && state.rawProfile.login) ||
        "";
      const token = els.tokenInput ? els.tokenInput.value.trim() : "";

      try {
        const enrichment = await GitHubApi.fetchRepoEnrichment(
          ownerLogin,
          repo.name,
          { token }
        );
        if (requestId !== state.drawerRequestId) return;

        if (
          enrichment &&
          enrichment.rateLimit &&
          (enrichment.rateLimit.limit != null ||
            enrichment.rateLimit.remaining != null ||
            enrichment.rateLimit.resetAt != null)
        ) {
          const mergedRate = {
            limit:
              enrichment.rateLimit.limit != null
                ? enrichment.rateLimit.limit
                : state.rateLimit && state.rateLimit.limit,
            remaining:
              enrichment.rateLimit.remaining != null
                ? enrichment.rateLimit.remaining
                : state.rateLimit && state.rateLimit.remaining,
            resetAt:
              enrichment.rateLimit.resetAt != null
                ? enrichment.rateLimit.resetAt
                : state.rateLimit && state.rateLimit.resetAt,
          };
          state.rateLimit = mergedRate;
          renderRateLimit(mergedRate);
        }

        if (!enrichment.partial) {
          state.enrichmentsByKey.set(repoKey, {
            readmeText: enrichment.readmeText,
            languages: enrichment.languages || {},
          });
        }

        let updatedRepo = currentRepo;
        if (Analyzer && typeof Analyzer.analyzeRepoCapabilities === "function") {
          const prevDomain = currentRepo.domain;
          updatedRepo = Analyzer.analyzeRepoCapabilities(
            currentRepo,
            enrichment.readmeText || ""
          );
          const idx = state.analyzedRepos.findIndex(function (item) {
            return getRepoKey(item) === repoKey;
          });
          if (idx >= 0) {
            state.analyzedRepos[idx] = updatedRepo;
          }
          populateFilterSelects();
          if (
            prevDomain !== updatedRepo.domain &&
            Charts &&
            typeof Charts.renderCharts === "function"
          ) {
            Charts.renderCharts(state.analyzedRepos, {
              domainCanvas: els.domainChart,
              languageCanvas: els.languageChart,
              domainFallback: els.domainChartFallback,
              languageFallback: els.languageChartFallback,
            });
          }
          applyFiltersAndRender();
        }

        renderDrawerAnalysis(updatedRepo);
        renderDrawerLanguages(enrichment.languages);
        renderMarkdownSafeDom(els.drawerReadme, enrichment.readmeText);
      } catch (err) {
        if (requestId !== state.drawerRequestId) return;
        if (err && (err.remaining != null || err.resetAt != null)) {
          const nextRate = {
            limit: state.rateLimit && state.rateLimit.limit,
          };
          if (err.remaining != null) nextRate.remaining = err.remaining;
          if (err.resetAt != null) nextRate.resetAt = err.resetAt;
          state.rateLimit = { ...(state.rateLimit || {}), ...nextRate };
          renderRateLimit(nextRate);
        }
        if (els.drawerLanguages) {
          els.drawerLanguages.replaceChildren();
          const msg = document.createElement("span");
          msg.className = "muted-text";
          msg.textContent = "Không tải được ngôn ngữ chi tiết lúc này.";
          els.drawerLanguages.appendChild(msg);
        }
        if (els.drawerReadme) {
          els.drawerReadme.replaceChildren();
          const p = document.createElement("p");
          p.className = "muted-text";
          p.textContent =
            (err && err.message) ||
            "Không thể tải README lúc này. Dữ liệu phân tích metadata vẫn được giữ nguyên.";
          els.drawerReadme.appendChild(p);
        }
      }
    }

    function syncDrawerBodyState(isOpen) {
      if (typeof document === "undefined" || !document.body) return;
      const wasOpen = document.body.classList.contains("is-drawer-open");
      document.body.classList.toggle("is-drawer-open", Boolean(isOpen));
      if (wasOpen !== Boolean(isOpen) && Graph && typeof Graph.fitGraph === "function") {
        setTimeout(function () {
          Graph.fitGraph();
        }, 210);
      }
    }

    function closeRepoDrawer() {
      if (!els.repoDrawer) return;
      if (typeof els.repoDrawer.hidePopover === "function") {
        if (els.repoDrawer.matches(":popover-open")) {
          els.repoDrawer.hidePopover();
        }
      } else if (els.repoDrawer.open && typeof els.repoDrawer.close === "function") {
        els.repoDrawer.close();
      } else {
        els.repoDrawer.removeAttribute("open");
      }
      syncDrawerBodyState(false);
    }

    function updateUrlQueryUsername(username) {
      if (!root.history || typeof root.history.replaceState !== "function") {
        return;
      }
      try {
        const nextUrl = new URL(root.location.href);
        nextUrl.searchParams.set("user", username);
        nextUrl.searchParams.delete("profile");
        root.history.replaceState(null, "", nextUrl.toString());
      } catch (_) {
        // Ignore URL update errors on restricted file:// origins
      }
    }

    async function runAnalyze(rawInput, options) {
      const requestId = ++state.analyzeRequestId;
      const opts = options && typeof options === "object" ? options : {};
      const forceRefresh = Boolean(opts.forceRefresh);
      const text = typeof rawInput === "string" ? rawInput : "";

      setStatus("loading", "Đang kiểm tra và tải dữ liệu từ GitHub...");

      if (!Sanitize || !GitHubApi || !Analyzer) {
        setStatus("error", "Không thể khởi tạo module phân tích phía client.");
        return;
      }

      const parsed = Sanitize.parseGithubInput(text);
      if (!parsed.ok) {
        setStatus("error", parsed.error || "Tên GitHub hoặc URL không hợp lệ.");
        return;
      }

      const token = els.tokenInput ? els.tokenInput.value.trim() : "";

      try {
        const result = await GitHubApi.fetchProfileAndRepos(parsed.username, {
          token,
          forceRefresh,
        });
        if (requestId !== state.analyzeRequestId) return;

        ++state.drawerRequestId;
        state.activeRepoKey = null;
        closeRepoDrawer();
        if (els.drawerTitle) els.drawerTitle.textContent = "Chi tiết Repository";
        if (els.drawerMeta) els.drawerMeta.textContent = "";
        if (els.drawerReadme) els.drawerReadme.replaceChildren();
        state.enrichmentsByKey.clear();
        state.rawProfile = result.profile;
        state.rateLimit = result.rateLimit || null;
        state.analyzedRepos = (result.repos || []).map(function (repo) {
          return Analyzer.analyzeRepoCapabilities(repo);
        });
        state.profileIntel = Analyzer.synthesizeUserProfile(
          result.profile,
          state.analyzedRepos
        );

        resetFilters();
        populateFilterSelects();
        renderProfileSection();

        if (Charts && typeof Charts.renderCharts === "function") {
          Charts.renderCharts(state.analyzedRepos, {
            domainCanvas: els.domainChart,
            languageCanvas: els.languageChart,
            domainFallback: els.domainChartFallback,
            languageFallback: els.languageChartFallback,
          });
        }

        applyFiltersAndRender();

        const login =
          (state.profileIntel && state.profileIntel.username) || parsed.username;
        updateUrlQueryUsername(login);

        const cacheNote = result.fromCache ? " (từ cache phiên)" : "";
        const truncNote = result.truncated
          ? " · Đã đạt giới hạn trang tối đa"
          : "";
        setStatus(
          "success",
          `Đã phân tích ${state.analyzedRepos.length} repository công khai của @${login}${cacheNote}${truncNote}.`,
          result.rateLimit
        );
      } catch (err) {
        if (requestId !== state.analyzeRequestId) return;
        const errRate =
          err && (err.remaining != null || err.resetAt != null)
            ? {
                limit:
                  err.code === "RATE_LIMIT" && !token
                    ? 60
                    : state.rateLimit && state.rateLimit.limit,
                remaining: err.remaining,
                resetAt: err.resetAt,
              }
            : undefined;
        setStatus(
          "error",
          (err && err.message) || "Đã xảy ra lỗi khi tải dữ liệu từ GitHub.",
          errRate
        );
      }
    }

    function bindEvents() {
      if (els.lookupForm) {
        els.lookupForm.addEventListener("submit", function (e) {
          e.preventDefault();
          runAnalyze(els.usernameInput ? els.usernameInput.value : "", {
            forceRefresh: false,
          });
        });
      }

      if (els.refreshBtn) {
        els.refreshBtn.addEventListener("click", function () {
          runAnalyze(els.usernameInput ? els.usernameInput.value : "", {
            forceRefresh: true,
          });
        });
      }

      document.querySelectorAll("[data-sample-user]").forEach(function (chip) {
        chip.addEventListener("click", function () {
          const sample = chip.getAttribute("data-sample-user") || "";
          if (els.usernameInput) els.usernameInput.value = sample;
          runAnalyze(sample, { forceRefresh: false });
        });
      });

      document.querySelectorAll("[data-need]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const need = btn.getAttribute("data-need") || "all";
          state.criteria.need = need;
          state.criteria.sort = need !== "all" ? "need" : "updated";
          state.currentPage = 1;
          syncFilterControlsFromCriteria();
          applyFiltersAndRender();
        });
      });

      if (els.domainFilter) {
        els.domainFilter.addEventListener("change", function () {
          state.criteria.domain = els.domainFilter.value || "all";
          state.currentPage = 1;
          applyFiltersAndRender();
        });
      }

      if (els.languageFilter) {
        els.languageFilter.addEventListener("change", function () {
          state.criteria.language = els.languageFilter.value || "all";
          state.currentPage = 1;
          applyFiltersAndRender();
        });
      }

      if (els.originFilter) {
        els.originFilter.addEventListener("change", function () {
          state.criteria.origin = els.originFilter.value || "all";
          state.currentPage = 1;
          applyFiltersAndRender();
        });
      }

      if (els.sortSelect) {
        els.sortSelect.addEventListener("change", function () {
          state.criteria.sort = els.sortSelect.value || "updated";
          state.currentPage = 1;
          applyFiltersAndRender();
        });
      }

      if (els.searchInput) {
        els.searchInput.addEventListener("input", function () {
          state.criteria.search = els.searchInput.value || "";
          state.currentPage = 1;
          applyFiltersAndRender();
        });
      }

      if (els.viewCardsBtn) {
        els.viewCardsBtn.addEventListener("click", function () {
          state.viewMode = "cards";
          syncViewModeControls();
        });
      }

      if (els.viewTableBtn) {
        els.viewTableBtn.addEventListener("click", function () {
          state.viewMode = "table";
          syncViewModeControls();
        });
      }

      if (els.pageSizeSelect) {
        els.pageSizeSelect.addEventListener("change", function () {
          state.pageSizeMode = els.pageSizeSelect.value || "auto";
          state.currentPage = 1;
          renderRepoTable();
        });
      }

      if (els.prevPageBtn) {
        els.prevPageBtn.addEventListener("click", function () {
          if (state.currentPage > 1) {
            state.currentPage -= 1;
            renderRepoTable();
          }
        });
      }

      if (els.nextPageBtn) {
        els.nextPageBtn.addEventListener("click", function () {
          state.currentPage += 1;
          renderRepoTable();
        });
      }

      if (els.graphModeNetworkBtn) {
        els.graphModeNetworkBtn.addEventListener("click", function () {
          if (state.graphViewMode === "network") return;
          state.graphViewMode = "network";
          renderGraph();
        });
      }

      if (els.graphModeArchBtn) {
        els.graphModeArchBtn.addEventListener("click", function () {
          if (state.graphViewMode === "arch") return;
          state.graphViewMode = "arch";
          renderGraph();
        });
      }

      if (els.graphExportSvgBtn) {
        els.graphExportSvgBtn.addEventListener("click", function () {
          const svg = getExportableArchSvg();
          if (!svg || !ArchMap || typeof ArchMap.downloadArchSvg !== "function") return;
          const handle =
            (state.profileIntel && state.profileIntel.username) || "github-profile";
          ArchMap.downloadArchSvg(svg, `${handle}-architecture.svg`);
        });
      }

      if (els.graphExportPngBtn) {
        els.graphExportPngBtn.addEventListener("click", function () {
          const svg = getExportableArchSvg();
          if (!svg || !ArchMap || typeof ArchMap.downloadArchPng !== "function") return;
          const handle =
            (state.profileIntel && state.profileIntel.username) || "github-profile";
          ArchMap.downloadArchPng(svg, `${handle}-architecture.png`);
        });
      }

      if (els.graphExpandBtn && els.graphBox) {
        els.graphExpandBtn.addEventListener("click", function () {
          const expanded = els.graphBox.classList.toggle("is-expanded");
          els.graphExpandBtn.setAttribute("aria-expanded", expanded ? "true" : "false");
          els.graphExpandBtn.textContent = expanded ? "Thu gọn" : "Mở rộng";
          if (Graph && typeof Graph.fitGraph === "function") {
            setTimeout(function () {
              Graph.fitGraph();
            }, 60);
          }
        });
      }

      if (els.backToTopBtn) {
        els.backToTopBtn.addEventListener("click", function () {
          root.scrollTo({ top: 0, behavior: "smooth" });
        });
        root.addEventListener(
          "scroll",
          function () {
            els.backToTopBtn.hidden = (root.scrollY || 0) < 420;
          },
          { passive: true }
        );
      }

      if (els.closeDrawerBtn) {
        els.closeDrawerBtn.addEventListener("click", closeRepoDrawer);
      }

      if (els.repoDrawer) {
        els.repoDrawer.addEventListener("toggle", function (e) {
          if (e && typeof e.newState === "string") {
            syncDrawerBodyState(e.newState === "open");
          }
        });
      }

      if (els.repoDrawer && typeof els.repoDrawer.showPopover !== "function") {
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && els.repoDrawer.open) {
            closeRepoDrawer();
          }
        });
      }
    }

    function init() {
      if (initialized) return;
      initialized = true;
      collectElements();
      bindEvents();

      try {
        const params = new URLSearchParams(root.location.search || "");
        const initialUser = (
          params.get("user") ||
          params.get("profile") ||
          ""
        ).trim();
        if (initialUser) {
          if (els.usernameInput) els.usernameInput.value = initialUser;
          runAnalyze(initialUser, { forceRefresh: false });
        }
      } catch (_) {
        // Ignore query parsing errors
      }
    }

    if (typeof document !== "undefined") {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
      } else {
        init();
      }
    }

    return {
      init,
      runAnalyze,
      openRepoDrawer,
      closeRepoDrawer,
      getState: function () {
        return state;
      },
    };
  }
);
