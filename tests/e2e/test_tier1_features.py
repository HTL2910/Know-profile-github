from __future__ import annotations

import copy

from playwright.sync_api import Page

from helpers import (
    S,
    assert_dom_xss_clean,
    assert_no_bad_literals,
    assert_no_runtime_errors,
    block_cdns,
    close_repo_drawer,
    get_repo_count_number,
    get_repo_items,
    get_select_options,
    get_visual_state,
    install_github_routes,
    is_drawer_visible,
    load_fixture,
    open_app,
    open_repo_drawer,
    select_option_tolerant,
    submit_profile,
    wait_for_refresh_or_submit,
)


# ---------------------------------------------------------------------------
# F1: Input Parsing & Validation (5 tests)
# ---------------------------------------------------------------------------


def test_f1_plain_username_submit(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert_no_runtime_errors(app_page)


def test_f1_full_github_url_with_path_and_query(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(
        app_page,
        "https://github.com/alex-dev-vn/vn-ocr-vision?tab=repositories",
        expect_state="success",
    )

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert_no_runtime_errors(app_page)


def test_f1_at_prefixed_and_whitespace_input(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "  @alex-dev-vn  ", expect_state="success")

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert_no_runtime_errors(app_page)


def test_f1_enter_key_submits_form(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", via_enter=True, expect_state="success")

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert_no_runtime_errors(app_page)


def test_f1_empty_or_invalid_username_shows_error_without_network(
    app_page: Page, static_server_url: str
) -> None:
    reqs = install_github_routes(app_page, {})
    open_app(app_page, static_server_url)

    msg_empty = submit_profile(app_page, "", expect_state="error")
    assert msg_empty
    msg_bad = submit_profile(app_page, "invalid user!", expect_state="error")
    assert msg_bad
    assert reqs == [], f"Expected 0 network calls for invalid input, got {reqs}"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F2: Client-Side GitHub API Fetcher & Errors (5 tests)
# ---------------------------------------------------------------------------


def test_f2_fetches_profile_and_all_paginated_repos(
    app_page: Page, static_server_url: str
) -> None:
    paged = load_fixture("paginated_user.json")
    reqs = install_github_routes(app_page, {"mega-builder": paged})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "mega-builder", expect_state="success")

    repo_reqs = [r for r in reqs if r["path"].endswith("/repos")]
    assert len(repo_reqs) >= 2, f"Expected >=2 repo page requests, got {repo_reqs}"
    assert get_repo_count_number(app_page) == 125
    assert get_repo_items(app_page).count() == 125
    assert_no_runtime_errors(app_page)


def test_f2_optional_pat_sent_as_bearer_and_never_persisted(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    assert app_page.locator(S.TOKEN_INPUT).get_attribute("type") == "password"
    secret = "ghp_testtoken123"
    submit_profile(app_page, "alex-dev-vn", token=secret, expect_state="success")

    api_gets = [r for r in reqs if r["method"] == "GET"]
    assert api_gets and all(r["headers"].get("authorization") == f"Bearer {secret}" for r in api_gets)
    leaked = app_page.evaluate(
        """(tok) => {
            return (
                JSON.stringify(localStorage).includes(tok) ||
                JSON.stringify(sessionStorage).includes(tok) ||
                document.cookie.includes(tok) ||
                location.href.includes(tok)
            );
        }""",
        secret,
    )
    assert not leaked, "PAT leaked into browser storage, cookies, or URL"
    assert_no_runtime_errors(app_page)


def test_f2_rate_limit_info_displayed_from_headers(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(
        app_page,
        {"alex-dev-vn": normal},
        default_rate_limit={"X-RateLimit-Limit": "60", "X-RateLimit-Remaining": "42"},
    )
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    rate_text = app_page.locator(S.RATE_LIMIT_INFO).inner_text()
    assert "42" in rate_text, f"Expected remaining quota '42' in #rateLimitInfo, got {rate_text!r}"
    assert_no_runtime_errors(app_page)


def test_f2_cache_reuses_result_and_refresh_bypasses_cache(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    first_count = len([r for r in reqs if r["method"] == "GET"])
    assert first_count >= 2

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    second_count = len([r for r in reqs if r["method"] == "GET"])
    assert second_count == first_count, "Expected second submit to hit in-memory cache"

    wait_for_refresh_or_submit(
        app_page,
        lambda: app_page.locator(S.REFRESH_BTN).click(),
        expect_state="success",
        captured_requests=reqs,
        min_new_requests=2,
    )
    third_count = len([r for r in reqs if r["method"] == "GET"])
    assert third_count > second_count, "Expected #refreshBtn to bypass cache and trigger fresh API calls"
    assert_no_runtime_errors(app_page)


def test_f2_404_user_not_found_shows_clear_error(
    app_page: Page, static_server_url: str
) -> None:
    install_github_routes(app_page, {})
    open_app(app_page, static_server_url)

    err_text = submit_profile(app_page, "nobody-here-xyz", expect_state="error")
    assert err_text
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


# ---------------------------------------------------------------------------
# F3: Lazy Repo README & Languages (5 tests)
# ---------------------------------------------------------------------------


def test_f3_initial_analysis_does_not_eagerly_fetch_readmes(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    eager_enrichment = [
        r for r in reqs if r["path"].endswith("/readme") or r["path"].endswith("/languages")
    ]
    assert eager_enrichment == [], f"Expected zero eager /readme or /languages calls, got {eager_enrichment}"
    assert_no_runtime_errors(app_page)


def test_f3_inspect_repo_opens_drawer_and_fetches_readme_utf8(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")

    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('Nhận dạng tiếng Việt')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    readme_text = app_page.locator(S.DRAWER_README).inner_text()
    assert "Nhận dạng tiếng Việt" in readme_text
    assert "🔍" in readme_text
    assert "🚀" in readme_text
    assert any(r["path"] == "/repos/alex-dev-vn/vn-ocr-vision/readme" for r in reqs)
    assert_no_runtime_errors(app_page)


def test_f3_inspect_repo_handles_missing_readme_404_gracefully(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "fast-cli-runner")

    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').trim().length > 0""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    assert is_drawer_visible(app_page)
    assert app_page.locator(S.STATUS_BANNER).get_attribute("data-state") == "success"
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_f3_drawer_displays_language_breakdown_from_lazy_fetch(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "webgl-shadow-engine")

    app_page.wait_for_function(
        """(sel) => {
            const txt = (document.querySelector(sel)?.innerText || '');
            return txt.includes('JavaScript') && txt.includes('GLSL');
        }""",
        arg=S.REPO_DRAWER,
        timeout=10000,
    )
    assert any(r["path"] == "/repos/alex-dev-vn/webgl-shadow-engine/languages" for r in reqs)
    assert_no_runtime_errors(app_page)


def test_f3_close_drawer_button_hides_drawer(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")
    assert is_drawer_visible(app_page)

    close_repo_drawer(app_page)
    assert not is_drawer_visible(app_page)
    assert get_repo_items(app_page).count() == 8
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F4: General Domain & Stack Classifier (5 tests)
# ---------------------------------------------------------------------------


def test_f4_classifies_multiple_software_domains(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    domain_opts = get_select_options(app_page, S.DOMAIN_FILTER)
    non_all = [o for o in domain_opts if o["value"].lower() not in ("", "all")]
    assert len(non_all) >= 4, f"Expected >=4 classified domains in #domainFilter, got {domain_opts}"
    assert app_page.locator(S.PROFILE_DOMAINS).inner_text().strip() != ""
    assert_no_runtime_errors(app_page)


def test_f4_detects_tech_stack_badges(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    page_text = (
        app_page.locator(S.PROFILE_SECTION).inner_text()
        + "\n"
        + app_page.locator(S.REPO_TABLE_BODY).inner_text()
    )
    matched = [kw for kw in ("PyTorch", "ONNX", "Three.js", "Unity", "React") if kw.lower() in page_text.lower()]
    assert len(matched) >= 3, f"Expected >=3 detected tech stack tokens, found {matched}"
    assert_no_runtime_errors(app_page)


def test_f4_classifies_from_name_and_description_when_topics_empty(
    app_page: Page, static_server_url: str
) -> None:
    base = copy.deepcopy(load_fixture("zero_repo_user.json"))
    base["profile"]["public_repos"] = 1
    base["repos"] = [
        {
            **load_fixture("normal_user.json")["repos"][0],
            "id": 9101,
            "name": "rag-agent-eval",
            "full_name": "fresh-joiner/rag-agent-eval",
            "description": "LLM evaluation with PyTorch",
            "language": "Python",
            "topics": [],
            "owner": {
                "login": "fresh-joiner",
                "id": 66001100,
                "type": "User",
                "avatar_url": base["profile"]["avatar_url"],
                "html_url": base["profile"]["html_url"],
            },
        }
    ]
    install_github_routes(app_page, {"fresh-joiner": base})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    row_text = get_repo_items(app_page).first.inner_text()
    assert "AI / ML" in row_text or "AI" in row_text, f"Expected AI/ML domain in row: {row_text!r}"
    assert_no_runtime_errors(app_page)


def test_f4_language_fallback_classification(app_page: Page, static_server_url: str) -> None:
    base = copy.deepcopy(load_fixture("zero_repo_user.json"))
    template_repo = copy.deepcopy(load_fixture("normal_user.json")["repos"][0])
    base["profile"]["public_repos"] = 3
    base["repos"] = []
    for idx, (rname, lang) in enumerate([("style-kit", "CSS"), ("droid-app", "Kotlin"), ("tf-stack", "HCL")], start=1):
        r = copy.deepcopy(template_repo)
        r.update(
            {
                "id": 9200 + idx,
                "name": rname,
                "full_name": f"fresh-joiner/{rname}",
                "description": None,
                "topics": [],
                "language": lang,
            }
        )
        base["repos"].append(r)
    install_github_routes(app_page, {"fresh-joiner": base})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    assert get_repo_items(app_page).count() == 3
    assert_no_bad_literals(app_page.locator(S.REPO_TABLE_BODY).inner_text())
    assert_no_runtime_errors(app_page)


def test_f4_unclassifiable_repo_falls_back_to_other(
    app_page: Page, static_server_url: str
) -> None:
    base = copy.deepcopy(load_fixture("zero_repo_user.json"))
    template_repo = copy.deepcopy(load_fixture("normal_user.json")["repos"][0])
    template_repo.update(
        {
            "id": 9301,
            "name": "misc-123",
            "full_name": "fresh-joiner/misc-123",
            "description": "random personal scratchpad",
            "topics": [],
            "language": None,
        }
    )
    base["profile"]["public_repos"] = 1
    base["repos"] = [template_repo]
    install_github_routes(app_page, {"fresh-joiner": base})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    row_text = get_repo_items(app_page).first.inner_text()
    assert "Other" in row_text, f"Expected fallback domain 'Other', got {row_text!r}"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F5: Profile Intelligence Synthesizer (5 tests)
# ---------------------------------------------------------------------------


def test_f5_populates_profile_identity_and_archetype(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    for sel in (
        S.PROFILE_NAME,
        S.PROFILE_HANDLE,
        S.PROFILE_BIO,
        S.PROFILE_ARCHETYPE,
        S.PROFILE_SUMMARY,
        S.PROFILE_STATS,
    ):
        assert app_page.locator(sel).inner_text().strip() != "", f"{sel} was empty"
    assert "Nguyễn Minh Tuấn" in app_page.locator(S.PROFILE_NAME).inner_text()
    assert_no_runtime_errors(app_page)


def test_f5_weights_original_repos_over_forks_in_specialties(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    install_github_routes(app_page, {"fork-collector": fork_heavy})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")

    intel_text = (
        app_page.locator(S.PROFILE_DOMAINS).inner_text()
        + "\n"
        + app_page.locator(S.PROFILE_SUMMARY).inner_text()
        + "\n"
        + app_page.locator(S.PROFILE_ARCHETYPE).inner_text()
    )
    assert "AI / ML" in intel_text or "AI" in intel_text, (
        f"Expected original AI/ML specialty to dominate over forks; got {intel_text!r}"
    )
    assert_no_runtime_errors(app_page)


def test_f5_zero_repo_profile_renders_without_nan(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    install_github_routes(app_page, {"fresh-joiner": zero})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert get_repo_count_number(app_page) == 0
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)


def test_f5_organization_account_synthesized_cleanly(
    app_page: Page, static_server_url: str
) -> None:
    org = load_fixture("org_user.json")
    install_github_routes(app_page, {"acme-open-labs": org})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "acme-open-labs", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "Acme Open Labs" in app_page.locator(S.PROFILE_NAME).inner_text()
    assert get_repo_items(app_page).count() == 4
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)


def test_f5_profile_strengths_and_stats_accuracy(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    stats_text = app_page.locator(S.PROFILE_STATS).inner_text()
    strengths_text = app_page.locator(S.PROFILE_STRENGTHS).inner_text().strip()
    assert "8" in stats_text, f"Expected total repo count 8 in #profileStats: {stats_text!r}"
    assert "429" in stats_text or "427" in stats_text or "7" in stats_text, (
        f"Expected total stars or original count in #profileStats: {stats_text!r}"
    )
    assert strengths_text != "", "#profileStrengths should not be empty"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F6: Repo Capability & Strength Analysis (5 tests)
# ---------------------------------------------------------------------------


def test_f6_original_vs_fork_indicators_distinguished(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    items = get_repo_items(app_page)
    orig_text = next(items.nth(i).inner_text() for i in range(items.count()) if "vn-ocr-vision" in items.nth(i).inner_text())
    fork_text = next(items.nth(i).inner_text() for i in range(items.count()) if "external-ui-fork" in items.nth(i).inner_text())
    assert "fork" in fork_text.lower()
    assert orig_text != fork_text
    assert_no_runtime_errors(app_page)


def test_f6_archived_repo_flagged_appropriately(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    install_github_routes(app_page, {"fork-collector": fork_heavy})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")

    items = get_repo_items(app_page)
    archived_row = next(
        items.nth(i).inner_text()
        for i in range(items.count())
        if "legacy-php-site" in items.nth(i).inner_text()
    )
    assert "archiv" in archived_row.lower() or "lưu trữ" in archived_row.lower(), (
        f"Expected archived indicator in row: {archived_row!r}"
    )
    assert_no_runtime_errors(app_page)


def test_f6_documented_and_demo_repo_strength_badges(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    open_repo_drawer(app_page, "webgl-shadow-engine")
    drawer_text = app_page.locator(S.REPO_DRAWER).inner_text().lower()
    assert any(tok in drawer_text for tok in ("demo", "pages", "live", "mit", "license")), (
        f"Expected demo/pages/license strength indicator in drawer: {drawer_text!r}"
    )
    assert_no_runtime_errors(app_page)


def test_f6_sparse_metadata_repo_handled_gracefully(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")

    assert get_repo_items(app_page).count() == 4
    table_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_no_bad_literals(table_text, allow_repo_null_name=True)
    assert_no_runtime_errors(app_page)


def test_f6_repo_drawer_shows_capabilities_and_need_reasons(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")

    drawer_text = app_page.locator(S.REPO_DRAWER).inner_text().strip()
    assert len(drawer_text) > 80, f"Expected rich capabilities & need reasons in drawer, got {drawer_text!r}"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F7: Need-Based Discovery & Filtering (5 tests)
# ---------------------------------------------------------------------------


def test_f7_need_tabs_filter_and_rank_repos(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    assert get_repo_count_number(app_page) == 8

    for sel in (S.NEED_LEARNING, S.NEED_USE, S.NEED_FORK, S.NEED_CONTRIBUTE):
        app_page.locator(sel).click()
        assert get_repo_count_number(app_page) >= 1
        assert get_repo_items(app_page).count() == get_repo_count_number(app_page)

    app_page.locator(S.NEED_ALL).click()
    assert get_repo_count_number(app_page) == 8
    assert_no_runtime_errors(app_page)


def test_f7_domain_filter_narrows_repo_list(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "Game")

    count = get_repo_items(app_page).count()
    assert 1 <= count < 8
    assert get_repo_count_number(app_page) == count
    table_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert "webgl-shadow-engine" in table_text or "unity-ecs-starter" in table_text
    assert_no_runtime_errors(app_page)


def test_f7_language_filter_narrows_repo_list(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "Python")

    assert get_repo_items(app_page).count() == 1
    assert "vn-ocr-vision" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_no_runtime_errors(app_page)


def test_f7_origin_filter_original_vs_fork(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "original")
    assert get_repo_items(app_page).count() == 7

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "fork")
    assert get_repo_items(app_page).count() == 1
    assert "external-ui-fork" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_no_runtime_errors(app_page)


def test_f7_search_and_sort_ordering(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    select_option_tolerant(app_page, S.SORT_SELECT, "stars")
    first_by_stars = get_repo_items(app_page).first.inner_text()
    assert "awesome-system-design-vn" in first_by_stars

    app_page.locator(S.SEARCH_INPUT).fill("ocr")
    assert get_repo_items(app_page).count() == 1
    assert "vn-ocr-vision" in get_repo_items(app_page).first.inner_text()
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F8: GitHub Dark UI, Charts & Knowledge Graph (5 tests)
# ---------------------------------------------------------------------------


def test_f8_github_dark_theme_tokens_applied(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    colors = app_page.evaluate(
        """() => {
            const body = getComputedStyle(document.body);
            const prof = getComputedStyle(document.querySelector('#profileSection'));
            return {
                bodyBg: body.backgroundColor,
                bodyColor: body.color,
                profBg: prof.backgroundColor,
            };
        }"""
    )
    assert colors["bodyBg"] == "rgb(13, 17, 23)", f"Unexpected body bg: {colors}"
    assert colors["bodyColor"] == "rgb(230, 237, 243)", f"Unexpected body color: {colors}"
    assert_no_runtime_errors(app_page)


def test_f8_charts_render_on_analyze(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART):
        st = get_visual_state(app_page, sel)
        assert st["exists"]
        assert (st["selfVisible"] and st["width"] > 0 and st["height"] > 0) or (
            st["parentWidth"] > 0 and st["parentHeight"] > 0 and st["text"] != ""
        ), f"Chart {sel} neither rendered canvas nor fallback: {st}"
    assert_no_runtime_errors(app_page)


def test_f8_knowledge_graph_renders_nodes_and_canvas(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    st = get_visual_state(app_page, S.KNOWLEDGE_GRAPH)
    assert st["exists"] and st["selfVisible"]
    assert st["width"] > 0 and st["height"] > 0
    assert st["hasCanvas"] or st["text"] != ""
    assert_no_runtime_errors(app_page)


def test_f8_responsive_mobile_container_query_layout(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    app_page.set_viewport_size({"width": 390, "height": 844})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    overflow = app_page.evaluate(
        "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 2, f"Horizontal overflow on 390px viewport: {overflow}px"
    assert get_repo_items(app_page).first.is_visible()
    assert_no_runtime_errors(app_page)


def test_f8_cdn_offline_fallback_zero_page_errors(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    block_cdns(app_page)
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert get_repo_items(app_page).count() == 8
    graph_st = get_visual_state(app_page, S.KNOWLEDGE_GRAPH)
    assert graph_st["exists"] and graph_st["selfVisible"] and graph_st["text"] != ""
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


# ---------------------------------------------------------------------------
# F9: Strict XSS-Safe DOM & URL Security (5 tests)
# ---------------------------------------------------------------------------


def test_f9_xss_in_profile_fields_rendered_as_plain_text(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")

    assert "<script>window.__xss=1</script>" in app_page.locator(S.PROFILE_NAME).inner_text()
    assert "<img src=x onerror=window.__xss=1>" in app_page.locator(S.PROFILE_BIO).inner_text()
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_f9_xss_in_repo_fields_and_topics_not_executed(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")

    table_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert "<script>window.__xss=1</script>" in table_text
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_f9_unsafe_url_schemes_rejected_in_links(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_f9_external_links_have_noopener_noreferrer(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "webgl-shadow-engine")

    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_f9_xss_in_lazy_readme_drawer_neutralized(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")
    open_repo_drawer(app_page, "repo-one")

    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('window.__xss=1')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)
