from __future__ import annotations

import base64
import json
import time

from playwright.sync_api import Page, Route

from helpers import (
    CORS_HEADERS,
    S,
    assert_dom_xss_clean,
    assert_no_bad_literals,
    assert_no_runtime_errors,
    block_cdns,
    close_repo_drawer,
    get_repo_count_number,
    get_repo_items,
    get_select_options,
    install_github_routes,
    is_drawer_visible,
    load_fixture,
    open_app,
    open_repo_drawer,
    select_option_tolerant,
    submit_profile,
    wait_for_status,
)


def _b64(text: str) -> str:
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def _rate_headers(remaining: str = "55") -> dict[str, str]:
    return {
        "Content-Type": "application/json; charset=utf-8",
        **CORS_HEADERS,
        "X-RateLimit-Limit": "60",
        "X-RateLimit-Remaining": remaining,
        "X-RateLimit-Reset": str(int(time.time()) + 1800),
    }


def test_t5_max_pages_truncation_ui_cap_at_10_pages(
    app_page: Page, static_server_url: str
) -> None:
    pages: dict[str, list[dict]] = {}
    for p in range(1, 12):
        pages[str(p)] = [
            {
                "id": 9000 + p,
                "name": f"page-repo-{p:02d}",
                "full_name": f"mega11/page-repo-{p:02d}",
                "html_url": f"https://github.com/mega11/page-repo-{p:02d}",
                "description": f"Repo on page {p}",
                "language": "TypeScript",
                "topics": ["web"],
                "stargazers_count": p,
                "forks_count": 0,
                "open_issues_count": 0,
                "watchers_count": p,
                "fork": False,
                "archived": False,
                "pushed_at": "2026-11-20T00:00:00Z",
                "updated_at": "2026-11-20T00:00:00Z",
                "owner": {"login": "mega11", "id": 770011},
            }
        ]

    scenario = {
        "profile": {
            "login": "mega11",
            "id": 770011,
            "type": "User",
            "name": "Mega Eleven Pages",
            "html_url": "https://github.com/mega11",
            "public_repos": 11,
            "followers": 10,
            "following": 2,
            "created_at": "2020-01-01T00:00:00Z",
        },
        "pages": pages,
    }
    block_cdns(app_page)
    install_github_routes(app_page, {"mega11": scenario})
    open_app(app_page, static_server_url)

    status_txt = submit_profile(app_page, "mega11", expect_state="success")
    assert "Đã đạt giới hạn trang tối đa" in status_txt
    assert get_repo_count_number(app_page) == 10
    assert get_repo_items(app_page).count() == 10
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_mid_pagination_page2_error_and_retry_recovery(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    fail_page2 = True

    def _route(route: Route) -> None:
        req = route.request
        if req.method.upper() == "OPTIONS":
            route.fulfill(status=204, headers=CORS_HEADERS, body="")
            return
        url = req.url
        if url.endswith("/users/midfail"):
            route.fulfill(
                status=200,
                headers=_rate_headers("50"),
                body=json.dumps({"login": "midfail", "id": 8801, "type": "User", "name": "Mid Fail"}),
            )
            return
        if "/repos" in url and "page=2" in url:
            if fail_page2:
                route.fulfill(
                    status=500,
                    headers=_rate_headers("49"),
                    body=json.dumps({"message": "Page 2 exploded"}),
                )
            else:
                route.fulfill(
                    status=200,
                    headers=_rate_headers("48"),
                    body=json.dumps([
                        {
                            "id": 2,
                            "name": "page2-recovered",
                            "html_url": "https://github.com/midfail/page2-recovered",
                            "description": "Recovered repo",
                            "language": "Python",
                            "fork": False,
                            "archived": False,
                            "pushed_at": "2026-11-20T00:00:00Z",
                            "owner": {"login": "midfail"},
                        }
                    ]),
                )
            return
        if "/repos" in url:
            headers = {
                **_rate_headers("49"),
                "Link": '<https://api.github.com/users/midfail/repos?per_page=100&page=2>; rel="next"',
            }
            route.fulfill(
                status=200,
                headers=headers,
                body=json.dumps([
                    {
                        "id": 1,
                        "name": "page1-repo",
                        "html_url": "https://github.com/midfail/page1-repo",
                        "description": "First page repo",
                        "language": "Python",
                        "fork": False,
                        "archived": False,
                        "pushed_at": "2026-11-20T00:00:00Z",
                        "owner": {"login": "midfail"},
                    }
                ]),
            )
            return
        route.fulfill(status=404, headers=_rate_headers("48"), body=json.dumps({"message": "Not Found"}))

    app_page.route("https://api.github.com/**", _route)
    open_app(app_page, static_server_url)

    err_txt = submit_profile(app_page, "midfail", expect_state="error")
    assert "500" in err_txt

    # Ensure cache was NOT poisoned: retrying succeeds without forceRefresh
    fail_page2 = False
    submit_profile(app_page, "midfail", expect_state="success")
    assert get_repo_count_number(app_page) == 2
    assert "page2-recovered" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_partial_drawer_enrichment_preserves_valid_half_and_retries(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    normal = load_fixture("normal_user.json")
    normal["languages_error"] = {
        "status": 500,
        "body": {"message": "Languages service down"},
    }
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")

    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('VN OCR Vision')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    assert "VN OCR Vision" in app_page.locator(S.DRAWER_README).inner_text()
    assert "Chưa có thống kê ngôn ngữ chi tiết" in app_page.locator("#drawerLanguages").inner_text()

    # Partial failure must NOT be cached: close and re-open after recovery fetches languages
    close_repo_drawer(app_page)
    normal.pop("languages_error", None)
    before_lang_reqs = len([r for r in reqs if r["path"].endswith("/languages")])
    open_repo_drawer(app_page, "vn-ocr-vision")
    app_page.wait_for_function(
        """() => (document.querySelector('#drawerLanguages')?.innerText || '').includes('Python')""",
        timeout=10000,
    )
    after_lang_reqs = len([r for r in reqs if r["path"].endswith("/languages")])
    assert after_lang_reqs > before_lang_reqs
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_readme_reclassification_syncs_domain_filter_and_table(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    scenario = {
        "profile": {
            "login": "reclass-user",
            "id": 55110,
            "type": "User",
            "name": "Reclass User",
            "html_url": "https://github.com/reclass-user",
            "created_at": "2022-01-01T00:00:00Z",
        },
        "repos": [
            {
                "id": 101,
                "name": "mystery-project",
                "html_url": "https://github.com/reclass-user/mystery-project",
                "description": None,
                "language": None,
                "topics": [],
                "stargazers_count": 3,
                "forks_count": 0,
                "fork": False,
                "archived": False,
                "pushed_at": "2026-11-20T00:00:00Z",
                "owner": {"login": "reclass-user"},
            },
            {
                "id": 102,
                "name": "plain-notes",
                "html_url": "https://github.com/reclass-user/plain-notes",
                "description": None,
                "language": None,
                "topics": [],
                "stargazers_count": 1,
                "forks_count": 0,
                "fork": False,
                "archived": False,
                "pushed_at": "2026-11-18T00:00:00Z",
                "owner": {"login": "reclass-user"},
            },
        ],
        "readmes": {
            "mystery-project": {
                "encoding": "base64",
                "content": _b64("# Mystery AI\nBuilt with PyTorch, OpenCV, LangChain, and LLM RAG agents."),
            }
        },
        "languages": {
            "mystery-project": {"Python": 12000},
        },
    }
    install_github_routes(app_page, {"reclass-user": scenario})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "reclass-user", expect_state="success")
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "Other")
    assert get_repo_count_number(app_page) == 2

    open_repo_drawer(app_page, "mystery-project")
    app_page.wait_for_function(
        """() => (document.querySelector('#drawerMeta')?.innerText || '').includes('AI / ML & Data')""",
        timeout=10000,
    )

    # Under active "Other" filter, mystery-project must no longer appear in #repoTableBody
    assert get_repo_count_number(app_page) == 1
    table_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert "mystery-project" not in table_text
    assert "plain-notes" in table_text

    opts = get_select_options(app_page, S.DOMAIN_FILTER)
    assert any("AI / ML & Data (1)" in o["label"] for o in opts), f"Expected AI / ML & Data (1) in {opts}"
    assert any("Other (1)" in o["label"] for o in opts), f"Expected Other (1) in {opts}"

    close_repo_drawer(app_page)
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "AI / ML & Data")
    assert get_repo_count_number(app_page) == 1
    assert "mystery-project" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_rate_limit_info_preserved_on_undefined_rate_error(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    rate_before = app_page.locator(S.RATE_LIMIT_INFO).inner_text().strip()
    assert "55/60" in rate_before

    # Simulate an unexpected error without remaining/resetAt fields
    app_page.evaluate(
        """() => {
            window.KnowProfile.GitHubApi.fetchRepoEnrichment = async () => {
                throw new TypeError('Unexpected error without rate limit fields');
            };
        }"""
    )
    open_repo_drawer(app_page, index=0)
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('Unexpected error')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    rate_after = app_page.locator(S.RATE_LIMIT_INFO).inner_text().strip()
    assert rate_after == rate_before, f"Expected #rateLimitInfo preserved ({rate_before!r}), got {rate_after!r}"
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_rapid_sample_chip_and_drawer_race_cancellation(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    normal = load_fixture("normal_user.json")
    org = load_fixture("org_user.json")
    install_github_routes(
        app_page,
        {
            "HTL2910": org,
            "octocat": normal,
            "alex-dev-vn": normal,
        },
    )
    open_app(app_page, static_server_url)

    # Inject true browser-side out-of-order fetch delay so slow first requests resolve AFTER fast second ones
    app_page.evaluate(
        """() => {
            const origFetch = window.fetch.bind(window);
            window.fetch = async (input, init) => {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                const res = await origFetch(input, init);
                if (url.includes('/users/HTL2910') || url.includes('vn-ocr-vision')) {
                    await new Promise((r) => setTimeout(r, 350));
                }
                return res;
            };
        }"""
    )

    # Rapid sample-chip race: HTL2910 (slow, 350ms) -> octocat (fast)
    app_page.locator('[data-sample-user="HTL2910"]').click()
    app_page.locator('[data-sample-user="octocat"]').click()
    wait_for_status(app_page, "success", timeout=10000)
    app_page.wait_for_timeout(450)
    expected_name = normal["profile"]["name"]
    assert expected_name in app_page.locator(S.PROFILE_NAME).inner_text()
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()

    # Rapid drawer switch race: open vn-ocr-vision (slow, 350ms), Escape, immediately open webgl-shadow-engine (fast)
    open_repo_drawer(app_page, "vn-ocr-vision")
    app_page.keyboard.press("Escape")
    open_repo_drawer(app_page, "webgl-shadow-engine")
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('WebGL Shadow Engine')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    app_page.wait_for_timeout(450)
    assert "webgl-shadow-engine" in app_page.locator("#drawerTitle").inner_text()
    assert "VN OCR Vision" not in app_page.locator(S.DRAWER_README).inner_text()
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_knowledge_graph_interactive_node_clicks(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    graph = app_page.locator(S.KNOWLEDGE_GRAPH)
    assert graph.is_visible()

    # Click domain chip in Knowledge Graph -> filters, clicking again toggles back to "all"
    domain_btn = graph.locator(".graph-fallback-group", has_text="Lĩnh vực").locator("button").first
    domain_label = domain_btn.inner_text()
    domain_name = domain_label.rsplit(" (", 1)[0]
    domain_btn.click()
    assert app_page.locator(S.DOMAIN_FILTER).input_value() == domain_name
    assert get_repo_count_number(app_page) < 8

    # Click same domain chip again -> toggles back to "all"
    graph.locator(".graph-fallback-group", has_text="Lĩnh vực").locator("button", has_text=domain_name).first.click()
    assert app_page.locator(S.DOMAIN_FILTER).input_value() == "all"
    assert get_repo_count_number(app_page) == 8

    # Click language chip -> filters, clicking again toggles back to "all"
    lang_btn = graph.locator(".graph-fallback-group", has_text="Ngôn ngữ chính").locator("button", has_text="Python").first
    lang_btn.click()
    assert app_page.locator(S.LANGUAGE_FILTER).input_value() == "Python"
    assert get_repo_count_number(app_page) < 8

    graph.locator(".graph-fallback-group", has_text="Ngôn ngữ chính").locator("button", has_text="Python").first.click()
    assert app_page.locator(S.LANGUAGE_FILTER).input_value() == "all"
    assert get_repo_count_number(app_page) == 8

    # Click repo chip -> opens detail drawer
    repo_btn = graph.locator(".graph-fallback-group", has_text="Repository tiêu biểu").locator("button").first
    repo_chip_name = repo_btn.inner_text().rsplit(" (", 1)[0]
    repo_btn.click()
    app_page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            return el && (el.matches(':popover-open') || el.hasAttribute('open'));
        }""",
        arg=S.REPO_DRAWER,
        timeout=5000,
    )
    assert is_drawer_visible(app_page)
    assert repo_chip_name in app_page.locator("#drawerTitle").inner_text()
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_knowledge_graph_vis_network_node_clicks(
    app_page: Page, static_server_url: str
) -> None:
    vis_stub = """
    window.vis = {
      DataSet: function(items) { this.items = items; },
      Network: function(container, data, options) {
        this._handlers = {};
        this.on = (ev, fn) => { this._handlers[ev] = fn; };
        this.fit = () => {};
        this.destroy = () => {};
        const box = document.createElement('div');
        box.setAttribute('data-testid', 'vis-stub-canvas');
        box.style.width = '100%';
        box.style.height = '100%';
        container.replaceChildren(box);
        window.__visClick = (nodeId) => {
          if (this._handlers.click) this._handlers.click({ nodes: [nodeId] });
        };
      }
    };
    """
    app_page.route("https://cdn.jsdelivr.net/**", lambda r: r.abort("failed"))
    app_page.route(
        "https://unpkg.com/**",
        lambda r: r.fulfill(
            status=200,
            headers={"Content-Type": "application/javascript; charset=utf-8"},
            body=vis_stub,
        ),
    )
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    assert app_page.locator('[data-testid="vis-stub-canvas"]').is_visible()

    # Click domain:0 -> filters domain, clicking domain:0 again -> resets to all
    app_page.evaluate("() => window.__visClick('domain:0')")
    selected_domain = app_page.locator(S.DOMAIN_FILTER).input_value()
    assert selected_domain != "all"
    app_page.evaluate("() => window.__visClick('domain:0')")
    assert app_page.locator(S.DOMAIN_FILTER).input_value() == "all"

    # Click lang:0 -> filters language, clicking lang:0 again -> resets to all
    app_page.evaluate("() => window.__visClick('lang:0')")
    selected_lang = app_page.locator(S.LANGUAGE_FILTER).input_value()
    assert selected_lang != "all"
    app_page.evaluate("() => window.__visClick('lang:0')")
    assert app_page.locator(S.LANGUAGE_FILTER).input_value() == "all"

    # Click repo:0 -> opens repo drawer
    app_page.evaluate("() => window.__visClick('repo:0')")
    app_page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            return el && (el.matches(':popover-open') || el.hasAttribute('open'));
        }""",
        arg=S.REPO_DRAWER,
        timeout=5000,
    )
    assert is_drawer_visible(app_page)
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_invalid_and_xss_query_params_blocked(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    for bad_query in (
        "user=javascript:alert(1)",
        "user=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E",
    ):
        open_app(app_page, static_server_url, query=bad_query)
        wait_for_status(app_page, "error", timeout=10000)
        assert app_page.locator(S.STATUS_BANNER).get_attribute("data-state") == "error"
        assert_dom_xss_clean(app_page)
        assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t5_drawer_dismiss_mobile_overflow_and_linked_badge_markdown(
    app_page: Page, static_server_url: str
) -> None:
    block_cdns(app_page)
    scenario = {
        "profile": {
            "login": "md-tester",
            "id": 99441,
            "type": "User",
            "name": "Markdown Tester",
            "html_url": "https://github.com/md-tester",
            "created_at": "2022-01-01T00:00:00Z",
        },
        "repos": [
            {
                "id": 501,
                "name": "md-repo-with-super-long-unbroken-name-" + ("x" * 60),
                "html_url": "https://github.com/md-tester/md-repo",
                "description": "Repo testing linked badges and mobile overflow",
                "language": "JavaScript",
                "topics": ["markdown"],
                "stargazers_count": 10,
                "forks_count": 2,
                "fork": False,
                "archived": False,
                "pushed_at": "2026-11-20T00:00:00Z",
                "owner": {"login": "md-tester"},
            }
        ],
        "readmes": {
            "md-repo-with-super-long-unbroken-name-" + ("x" * 60): {
                "encoding": "base64",
                "content": _b64(
                    "# Badge & Overflow Test\n\n"
                    "[![CI](https://img.shields.io/badge/ci-pass-green.svg)](https://github.com/md-tester/md-repo)\n\n"
                    "[Evil Link](javascript:alert(1))\n\n"
                    "```\n" + ("CONST_LONG_TOKEN_" * 14) + "\n```\n"
                ),
            }
        },
        "languages": {"JavaScript": 4200},
    }
    install_github_routes(app_page, {"md-tester": scenario})
    app_page.set_viewport_size({"width": 390, "height": 844})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "md-tester", expect_state="success")
    open_repo_drawer(app_page, index=0)
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('Badge & Overflow Test')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )

    readme_el = app_page.locator(S.DRAWER_README)
    # Linked badge must point to outer repo URL, NOT the shield image URL, and render 0 <img> tags
    badge_link = readme_el.locator('a[href="https://github.com/md-tester/md-repo"]')
    assert badge_link.count() == 1
    assert "CI" in badge_link.inner_text()
    assert readme_el.locator("img").count() == 0
    readme_text = readme_el.inner_text()
    assert "](https://github.com/md-tester/md-repo)" not in readme_text
    assert "Evil Link)" not in readme_text
    assert "Evil Link" in readme_text

    # Mobile 390x844 open-drawer overflow <= 2px
    overflow = app_page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 2, f"Mobile open-drawer overflow {overflow}px > 2px"

    # Escape dismisses drawer
    app_page.keyboard.press("Escape")
    app_page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            if (!el) return true;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display === 'none' || st.visibility === 'hidden' || r.width === 0;
        }""",
        arg=S.REPO_DRAWER,
        timeout=5000,
    )
    assert not is_drawer_visible(app_page)

    # Re-open and test outside-click light-dismiss (on desktop viewport where left side is uncovered)
    app_page.set_viewport_size({"width": 1280, "height": 900})
    open_repo_drawer(app_page, index=0)
    assert is_drawer_visible(app_page)
    app_page.mouse.click(20, 20)
    app_page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            if (!el) return true;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display === 'none' || st.visibility === 'hidden' || r.width === 0;
        }""",
        arg=S.REPO_DRAWER,
        timeout=5000,
    )
    assert not is_drawer_visible(app_page)

    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)
