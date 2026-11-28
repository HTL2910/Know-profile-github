from __future__ import annotations

import copy
import re
import time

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
    stub_cdns_empty,
    submit_profile,
    wait_for_refresh_or_submit,
)


# ---------------------------------------------------------------------------
# F1: Input Parsing & Validation (6 tests)
# ---------------------------------------------------------------------------


def test_t2_f1_01_empty_and_whitespace_input(
    app_page: Page, static_server_url: str
) -> None:
    reqs = install_github_routes(app_page, {})
    open_app(app_page, static_server_url)

    for raw in ("", "   ", "\t\n"):
        msg = submit_profile(app_page, raw, expect_state="error")
        assert msg
    assert reqs == []
    assert_no_runtime_errors(app_page)


def test_t2_f1_02_invalid_github_chars_and_hyphen_rules(
    app_page: Page, static_server_url: str
) -> None:
    reqs = install_github_routes(app_page, {})
    open_app(app_page, static_server_url)

    for bad_input in ("user name", "bad$user", "-lead", "trail-", "two--hyphens"):
        msg = submit_profile(app_page, bad_input, expect_state="error")
        assert msg, f"Expected error message for {bad_input!r}"
    assert reqs == [], f"Expected 0 API calls for invalid usernames, got {reqs}"
    assert_no_runtime_errors(app_page)


def test_t2_f1_03_username_length_bva(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    u1 = "a"
    u39 = "a" + ("b" * 37) + "c"
    u40 = "a" * 40
    b1 = copy.deepcopy(normal)
    b1["profile"]["login"] = u1
    b39 = copy.deepcopy(normal)
    b39["profile"]["login"] = u39

    reqs = install_github_routes(app_page, {u1: b1, u39: b39})
    open_app(app_page, static_server_url)

    submit_profile(app_page, u1, expect_state="success", captured_requests=reqs, min_new_requests=2)
    assert any(r["path"] == f"/users/{u1}" for r in reqs)

    submit_profile(app_page, u39, expect_state="success", captured_requests=reqs, min_new_requests=2)
    assert any(r["path"] == f"/users/{u39}" for r in reqs)

    count_before_40 = len(reqs)
    err_msg = submit_profile(app_page, u40, expect_state="error")
    assert err_msg
    assert len(reqs) == count_before_40, "40-char invalid username must not trigger API call"
    assert_no_runtime_errors(app_page)


def test_t2_f1_04_non_github_and_malformed_urls(
    app_page: Page, static_server_url: str
) -> None:
    reqs = install_github_routes(app_page, {})
    open_app(app_page, static_server_url)

    for bad_url in ("https://gitlab.com/alex-dev-vn", "https://github.com/", "://invalid"):
        msg = submit_profile(app_page, bad_url, expect_state="error")
        assert msg, f"Expected error for {bad_url!r}"
    assert reqs == []
    assert_no_runtime_errors(app_page)


def test_t2_f1_05_github_url_with_subpath_query_and_hash(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(
        app_page,
        "  https://github.com/alex-dev-vn/some-repo?tab=repositories#readme  ",
        expect_state="success",
    )

    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert_no_runtime_errors(app_page)


def test_t2_f1_06_uppercase_url_and_at_prefix(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "HTTP://WWW.GITHUB.COM/alex-dev-vn/", expect_state="success")
    assert any(r["path"] == "/users/alex-dev-vn" for r in reqs)

    submit_profile(app_page, "@alex-dev-vn", expect_state="success")
    assert "alex-dev-vn" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F2: Client-Side GitHub API Fetcher & Errors (6 tests)
# ---------------------------------------------------------------------------


def test_t2_f2_01_nonexistent_user_404(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    install_github_routes(
        app_page,
        {"ghost-404-user": {"error": errors_fixture["404_user"]}},
    )
    open_app(app_page, static_server_url)

    err_msg = submit_profile(app_page, "ghost-404-user", expect_state="error")
    assert err_msg
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f2_02_invalid_pat_401_and_no_leak(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(
        app_page,
        {"alex-dev-vn": normal},
        pat_validator=lambda tok: tok == "ghp_valid_only",
        errors_data=errors_fixture,
    )
    open_app(app_page, static_server_url)

    secret = "ghp_bad_secret_123"
    err_msg = submit_profile(app_page, "alex-dev-vn", token=secret, expect_state="error")
    assert err_msg
    leaked = app_page.evaluate(
        """(tok) => (
            location.href.includes(tok) ||
            JSON.stringify(localStorage).includes(tok) ||
            JSON.stringify(sessionStorage).includes(tok) ||
            document.cookie.includes(tok)
        )""",
        secret,
    )
    assert not leaked, "Invalid PAT leaked to storage, cookie, or URL"
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f2_03_primary_rate_limit_403(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    err_403 = copy.deepcopy(errors_fixture["403_rate_limit"])
    err_403["headers"]["X-RateLimit-Reset"] = str(int(time.time()) + 1800)
    install_github_routes(app_page, {"rate-victim": {"error": err_403}})
    open_app(app_page, static_server_url)

    err_msg = submit_profile(app_page, "rate-victim", expect_state="error")
    combined = (err_msg + " " + app_page.locator(S.RATE_LIMIT_INFO).inner_text()).lower()
    assert any(k in combined for k in ("rate", "limit", "giới hạn", "reset", "403", "thử lại"))
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f2_04_secondary_rate_limit_429(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    err_429 = copy.deepcopy(errors_fixture["429_rate_limit"])
    err_429["headers"]["X-RateLimit-Reset"] = str(int(time.time()) + 1800)
    install_github_routes(app_page, {"rate-429": {"error": err_429}})
    open_app(app_page, static_server_url)

    err_msg = submit_profile(app_page, "rate-429", expect_state="error")
    combined = (err_msg + " " + app_page.locator(S.RATE_LIMIT_INFO).inner_text()).lower()
    assert any(k in combined for k in ("rate", "limit", "giới hạn", "429", "60", "retry", "thử lại"))
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f2_05_pagination_over_100_repos(
    app_page: Page, static_server_url: str
) -> None:
    paged = load_fixture("paginated_user.json")
    reqs = install_github_routes(app_page, {"mega-builder": paged})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "mega-builder", expect_state="success")

    repo_reqs = [r for r in reqs if r["path"].endswith("/repos")]
    assert len(repo_reqs) >= 2
    assert any(r["path"] == "/user/77001122/repos" for r in repo_reqs)
    assert get_repo_count_number(app_page) == 125
    assert get_repo_items(app_page).count() == 125
    assert_no_runtime_errors(app_page)


def test_t2_f2_06_network_abort_and_refresh_recovery(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    mutable_sc = {"alex-dev-vn": {"abort": True}}
    reqs = install_github_routes(app_page, mutable_sc)
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="error")

    mutable_sc["alex-dev-vn"] = normal
    wait_for_refresh_or_submit(
        app_page,
        lambda: app_page.locator(S.REFRESH_BTN).click(),
        expect_state="success",
        captured_requests=reqs,
        min_new_requests=2,
    )
    assert get_repo_items(app_page).count() == 8
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


# ---------------------------------------------------------------------------
# F3: Lazy Repo README & Languages (5 tests)
# ---------------------------------------------------------------------------


def test_t2_f3_01_zero_eager_readme_or_languages_calls(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    reqs = install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    assert [r for r in reqs if r["path"].endswith("/readme")] == []
    assert [r for r in reqs if r["path"].endswith("/languages")] == []

    open_repo_drawer(app_page, "vn-ocr-vision")
    assert any(r["path"] == "/repos/alex-dev-vn/vn-ocr-vision/readme" for r in reqs)
    assert_no_runtime_errors(app_page)


def test_t2_f3_02_utf8_vietnamese_and_emoji_base64_decode(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")

    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('Nhận dạng tiếng Việt')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    readme_text = app_page.locator(S.DRAWER_README).inner_text()
    assert "\ufffd" not in readme_text, f"Corrupted UTF-8 replacement char in README: {readme_text!r}"
    assert "Nhận dạng tiếng Việt" in readme_text
    assert "🔍" in readme_text and "🚀" in readme_text
    drawer_text = app_page.locator(S.REPO_DRAWER).inner_text()
    assert "Python" in drawer_text and "Shell" in drawer_text
    assert_no_runtime_errors(app_page)


def test_t2_f3_03_missing_readme_404_graceful_drawer(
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


def test_t2_f3_04_drawer_enrichment_403_rate_limit(
    app_page: Page, static_server_url: str, errors_fixture: dict
) -> None:
    normal = copy.deepcopy(load_fixture("normal_user.json"))
    normal["readme_error"] = errors_fixture["403_rate_limit"]
    normal["languages_error"] = errors_fixture["403_rate_limit"]
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "webgl-shadow-engine")

    assert is_drawer_visible(app_page)
    assert get_repo_items(app_page).count() == 8
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f3_05_drawer_close_and_repo_switch_isolation(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "vn-ocr-vision")
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('VN OCR Vision')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )

    close_repo_drawer(app_page)
    assert not is_drawer_visible(app_page)

    open_repo_drawer(app_page, "webgl-shadow-engine")
    app_page.wait_for_function(
        """(sel) => (document.querySelector(sel)?.innerText || '').includes('WebGL Shadow Engine')""",
        arg=S.DRAWER_README,
        timeout=10000,
    )
    second_readme = app_page.locator(S.DRAWER_README).inner_text()
    assert "VN OCR Vision" not in second_readme
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F4: General Domain & Stack Classifier (5 tests)
# ---------------------------------------------------------------------------


def test_t2_f4_01_sparse_null_metadata_stability(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")

    assert get_repo_items(app_page).count() == 4
    assert_no_bad_literals(app_page.locator(S.REPO_TABLE_BODY).inner_text(), allow_repo_null_name=True)
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)


def test_t2_f4_02_dash_only_description_fallback(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")

    items = get_repo_items(app_page)
    dash_row = next(items.nth(i).inner_text() for i in range(items.count()) if "dash-only-desc" in items.nth(i).inner_text())
    assert "Python" in dash_row
    assert_no_runtime_errors(app_page)


def test_t2_f4_03_name_tokenization_classification_fallback(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")

    items = get_repo_items(app_page)
    py_row = next(items.nth(i).inner_text() for i in range(items.count()) if "pytorch-test-note" in items.nth(i).inner_text())
    assert "AI / ML" in py_row or "PyTorch" in py_row or "AI" in py_row, (
        f"Expected name-tokenized AI/ML or PyTorch inference for pytorch-test-note: {py_row!r}"
    )
    assert_no_runtime_errors(app_page)


def test_t2_f4_04_zero_repo_domain_distribution(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    install_github_routes(app_page, {"fresh-joiner": zero})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    assert get_repo_count_number(app_page) == 0
    assert_no_bad_literals(app_page.locator(S.PROFILE_DOMAINS).inner_text())
    assert_no_runtime_errors(app_page)


def test_t2_f4_05_multi_domain_breadth_normal_user(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    opts = get_select_options(app_page, S.DOMAIN_FILTER)
    non_other = [o for o in opts if o["value"].lower() not in ("", "all", "other")]
    assert len(non_other) >= 4, f"Expected >=4 distinct non-Other domains, got {opts}"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F5: Profile Intelligence Synthesizer (5 tests)
# ---------------------------------------------------------------------------


def test_t2_f5_01_zero_repo_profile_synthesis(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    install_github_routes(app_page, {"fresh-joiner": zero})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "fresh-joiner" in app_page.locator(S.PROFILE_HANDLE).inner_text().lower()
    assert app_page.locator(S.PROFILE_ARCHETYPE).inner_text().strip() != ""
    assert app_page.locator(S.PROFILE_SUMMARY).inner_text().strip() != ""
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)


def test_t2_f5_02_original_over_fork_domain_weighting(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    install_github_routes(app_page, {"fork-collector": fork_heavy})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")

    domains_txt = app_page.locator(S.PROFILE_DOMAINS).inner_text()
    summary_txt = app_page.locator(S.PROFILE_SUMMARY).inner_text()
    assert "AI / ML" in domains_txt or "AI / ML" in summary_txt or "AI" in domains_txt
    assert_no_runtime_errors(app_page)


def test_t2_f5_03_organization_account_synthesis(
    app_page: Page, static_server_url: str
) -> None:
    org = load_fixture("org_user.json")
    install_github_routes(app_page, {"acme-open-labs": org})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "acme-open-labs", expect_state="success")

    assert app_page.locator(S.PROFILE_SECTION).is_visible()
    assert "Acme Open Labs" in app_page.locator(S.PROFILE_NAME).inner_text()
    profile_txt = app_page.locator(S.PROFILE_SECTION).inner_text().lower()
    assert "organization" in profile_txt or "tổ chức" in profile_txt or "4" in app_page.locator(S.PROFILE_STATS).inner_text()
    assert_no_runtime_errors(app_page)


def test_t2_f5_04_null_profile_fields_fallback(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")

    assert "minimal-coder" in app_page.locator(S.PROFILE_NAME).inner_text().lower()
    assert_no_bad_literals(app_page.locator(S.PROFILE_SECTION).inner_text())
    assert_no_runtime_errors(app_page)


def test_t2_f5_05_schemeless_blog_url_normalization(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    blog_link = app_page.evaluate(
        """() => {
            const links = Array.from(document.querySelectorAll('#profileSection a[href]'));
            const match = links.find(a => (a.getAttribute('href') || '').includes('alexdev.itch.io'));
            return match ? {
                href: match.getAttribute('href'),
                target: match.getAttribute('target'),
                rel: match.getAttribute('rel') || ''
            } : null;
        }"""
    )
    assert blog_link is not None, "Expected normalized blog link inside #profileSection"
    assert blog_link["href"].startswith("https://alexdev.itch.io")
    if blog_link["target"] == "_blank":
        rel_tokens = blog_link["rel"].lower().split()
        assert "noopener" in rel_tokens and "noreferrer" in rel_tokens
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F6: Repo Capability & Strength Analysis (5 tests)
# ---------------------------------------------------------------------------


def test_t2_f6_01_original_vs_fork_vs_archived_indicators(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    install_github_routes(app_page, {"fork-collector": fork_heavy})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")

    items = get_repo_items(app_page)
    texts = [items.nth(i).inner_text() for i in range(items.count())]
    orig = next(t for t in texts if "torch-sparse-ops" in t)
    fork_row = next(t for t in texts if "css-grid-fork-1" in t)
    arch = next(t for t in texts if "legacy-php-site" in t)
    assert "fork" in fork_row.lower()
    assert "archiv" in arch.lower() or "lưu trữ" in arch.lower()
    assert orig != fork_row
    assert_no_runtime_errors(app_page)


def test_t2_f6_02_zero_size_sparse_repo_capability_safety(
    app_page: Page, static_server_url: str
) -> None:
    sparse = load_fixture("sparse_metadata_user.json")
    install_github_routes(app_page, {"minimal-coder": sparse})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "minimal-coder", expect_state="success")
    open_repo_drawer(app_page, "unnamed-tool")

    assert_no_bad_literals(app_page.locator(S.REPO_DRAWER).inner_text())
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f6_03_deployed_and_documented_repo_strengths(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "webgl-shadow-engine")

    drawer_txt = app_page.locator(S.REPO_DRAWER).inner_text().lower()
    assert "mit" in drawer_txt
    assert any(k in drawer_txt for k in ("pages", "demo", "live", "homepage", "webgl-shadow-engine"))
    assert_no_runtime_errors(app_page)


def test_t2_f6_04_template_repo_fork_or_learning_readiness(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    open_repo_drawer(app_page, "unity-ecs-starter")

    drawer_txt = app_page.locator(S.REPO_DRAWER).inner_text().lower()
    assert any(k in drawer_txt for k in ("template", "starter", "fork", "mit", "unity"))
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f6_05_zero_repo_list_empty_state(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    install_github_routes(app_page, {"fresh-joiner": zero})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    assert get_repo_items(app_page).count() == 0
    assert get_repo_count_number(app_page) == 0
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F7: Need-Based Discovery & Filtering (6 tests)
# ---------------------------------------------------------------------------


def test_t2_f7_01_no_match_search_empty_state(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    app_page.locator(S.SEARCH_INPUT).fill("zzzz_unmatched_999")

    assert get_repo_items(app_page).count() == 0
    assert get_repo_count_number(app_page) == 0
    assert_no_runtime_errors(app_page)


def test_t2_f7_02_regex_metacharacters_in_search(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    app_page.locator(S.SEARCH_INPUT).fill("[.*+?^${}()|[]")

    assert get_repo_items(app_page).count() == 0
    assert_no_runtime_errors(app_page)


def test_t2_f7_03_origin_filter_original_fork_active(
    app_page: Page, static_server_url: str
) -> None:
    fork_heavy = load_fixture("fork_heavy_user.json")
    install_github_routes(app_page, {"fork-collector": fork_heavy})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fork-collector", expect_state="success")
    assert get_repo_items(app_page).count() == 12

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "original")
    assert get_repo_items(app_page).count() == 3

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "fork")
    assert get_repo_items(app_page).count() == 9

    select_option_tolerant(app_page, S.ORIGIN_FILTER, "active")
    assert get_repo_items(app_page).count() == 2
    active_text = app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert "torch-sparse-ops" in active_text and "onnx-quant-bench" in active_text
    assert_no_runtime_errors(app_page)


def test_t2_f7_04_need_intent_switching(app_page: Page, static_server_url: str) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    app_page.locator(S.NEED_LEARNING).click()
    top_learning = " ".join(get_repo_items(app_page).nth(i).inner_text() for i in range(min(3, get_repo_items(app_page).count())))
    assert "awesome-system-design-vn" in top_learning

    app_page.locator(S.NEED_USE).click()
    top_use = " ".join(get_repo_items(app_page).nth(i).inner_text() for i in range(min(3, get_repo_items(app_page).count())))
    assert "webgl-shadow-engine" in top_use or "dark-metrics-ui" in top_use or "vn-ocr-vision" in top_use

    app_page.locator(S.NEED_FORK).click()
    top_fork = " ".join(get_repo_items(app_page).nth(i).inner_text() for i in range(min(3, get_repo_items(app_page).count())))
    assert "unity-ecs-starter" in top_fork or "llm-rag-agent" in top_fork or "vn-ocr-vision" in top_fork
    assert_no_runtime_errors(app_page)


def test_t2_f7_05_full_filter_reset_restores_baseline(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    select_option_tolerant(app_page, S.DOMAIN_FILTER, "AI")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "Python")
    app_page.locator(S.SEARCH_INPUT).fill("ocr")
    assert get_repo_items(app_page).count() == 1

    app_page.locator(S.NEED_ALL).click()
    select_option_tolerant(app_page, S.DOMAIN_FILTER, "all")
    select_option_tolerant(app_page, S.LANGUAGE_FILTER, "all")
    select_option_tolerant(app_page, S.ORIGIN_FILTER, "all")
    app_page.locator(S.SEARCH_INPUT).fill("")

    assert get_repo_items(app_page).count() == 8
    assert get_repo_count_number(app_page) == 8
    assert_no_runtime_errors(app_page)


def test_t2_f7_06_deterministic_sort_order(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    repo_names_by_len = sorted((r["name"] for r in normal["repos"]), key=len, reverse=True)

    def _ordered_names() -> list[str]:
        items = get_repo_items(app_page)
        count = items.count()
        assert count == len(normal["repos"])
        ordered: list[str] = []
        for i in range(count):
            row_text = items.nth(i).inner_text()
            matched = next((n for n in repo_names_by_len if n in row_text), None)
            assert matched is not None, f"Could not identify repo name in row {i}: {row_text!r}"
            ordered.append(matched)
        return ordered

    select_option_tolerant(app_page, S.SORT_SELECT, "stars")
    stars_order = _ordered_names()
    assert stars_order[:3] == ["awesome-system-design-vn", "vn-ocr-vision", "webgl-shadow-engine"]

    select_option_tolerant(app_page, S.SORT_SELECT, "forks")
    forks_order = _ordered_names()
    assert forks_order[:3] == ["awesome-system-design-vn", "vn-ocr-vision", "unity-ecs-starter"]

    select_option_tolerant(app_page, S.SORT_SELECT, "name")
    name_order = _ordered_names()
    assert name_order[:3] == ["awesome-system-design-vn", "dark-metrics-ui", "external-ui-fork"]

    select_option_tolerant(app_page, S.SORT_SELECT, "updated")
    updated_order = _ordered_names()
    assert updated_order[:3] == ["vn-ocr-vision", "dark-metrics-ui", "llm-rag-agent"]

    assert len({tuple(stars_order), tuple(forks_order), tuple(name_order), tuple(updated_order)}) == 4
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F8: GitHub Dark UI, Charts & Knowledge Graph (5 tests)
# ---------------------------------------------------------------------------


def test_t2_f8_01_both_cdns_unavailable_stubbed(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    stub_cdns_empty(app_page)
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART, S.KNOWLEDGE_GRAPH):
        st = get_visual_state(app_page, sel)
        assert st["exists"] and st["text"] != "", f"Expected fallback text for {sel}: {st}"
    assert_no_runtime_errors(app_page)


def test_t2_f8_02_unpkg_vis_network_aborted(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    block_cdns(app_page, domains=("unpkg.com",))
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    kg = get_visual_state(app_page, S.KNOWLEDGE_GRAPH)
    assert kg["exists"] and kg["selfVisible"] and kg["text"] != ""
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f8_03_jsdelivr_chartjs_aborted(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    block_cdns(app_page, domains=("cdn.jsdelivr.net",))
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")

    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART):
        st = get_visual_state(app_page, sel)
        assert st["exists"] and st["text"] != "", f"Expected chart fallback for {sel}: {st}"
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f8_04_zero_repo_chart_and_graph_safety(
    app_page: Page, static_server_url: str
) -> None:
    zero = load_fixture("zero_repo_user.json")
    install_github_routes(app_page, {"fresh-joiner": zero})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "fresh-joiner", expect_state="success")

    for sel in (S.DOMAIN_CHART, S.LANGUAGE_CHART, S.KNOWLEDGE_GRAPH):
        st = get_visual_state(app_page, sel)
        assert st["exists"]
        assert_no_bad_literals(st["text"])
    assert_no_runtime_errors(app_page)


def test_t2_f8_05_paginated_125_repo_graph_and_dark_theme(
    app_page: Page, static_server_url: str
) -> None:
    paged = load_fixture("paginated_user.json")
    install_github_routes(app_page, {"mega-builder": paged})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "mega-builder", expect_state="success")

    kg = get_visual_state(app_page, S.KNOWLEDGE_GRAPH)
    assert kg["exists"] and kg["selfVisible"] and kg["width"] > 0 and kg["height"] > 0
    bg = app_page.evaluate("() => getComputedStyle(document.body).backgroundColor")
    assert bg == "rgb(13, 17, 23)"
    assert_no_runtime_errors(app_page)


# ---------------------------------------------------------------------------
# F9: Strict XSS-Safe DOM & URL Security (7 tests)
# ---------------------------------------------------------------------------


def test_t2_f9_01_script_tag_injection_across_profile_and_repos(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")

    assert "<script>window.__xss=1</script>" in app_page.locator(S.PROFILE_NAME).inner_text()
    assert "<script>window.__xss=1</script>" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_t2_f9_02_img_onerror_and_svg_onload_injection(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")

    assert "<img src=x onerror=window.__xss=1>" in app_page.locator(S.PROFILE_BIO).inner_text()
    assert "<svg onload=window.__xss=1>" in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_t2_f9_03_attribute_breakout_onclick_and_onmouseover(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")

    items = get_repo_items(app_page)
    for i in range(items.count()):
        items.nth(i).hover()
    assert '" onclick="window.__xss=1' in app_page.locator(S.REPO_TABLE_BODY).inner_text()
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_t2_f9_04_unsafe_uri_scheme_blocking(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")
    open_repo_drawer(app_page, "mixed-case-scheme")

    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page, allow_network_status_noise=True)


def test_t2_f9_05_xss_in_lazy_readme_and_languages_drawer(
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
    readme_txt = app_page.locator(S.DRAWER_README).inner_text()
    assert "<script>window.__xss=1</script>" in readme_txt
    assert "<img src=x onerror=window.__xss=1>" in readme_txt
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_t2_f9_06_reflected_xss_in_username_and_search_inputs(
    app_page: Page, static_server_url: str
) -> None:
    normal = load_fixture("normal_user.json")
    install_github_routes(app_page, {"alex-dev-vn": normal})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "<img src=x onerror=window.__xss=1>", expect_state="error")
    assert_dom_xss_clean(app_page)

    submit_profile(app_page, "alex-dev-vn", expect_state="success")
    app_page.locator(S.SEARCH_INPUT).fill("<script>window.__xss=1</script>")
    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)


def test_t2_f9_07_external_link_rel_and_graph_tooltip_safety(
    app_page: Page, static_server_url: str
) -> None:
    xss = load_fixture("xss_payload_user.json")
    install_github_routes(app_page, {"xss-audit-target": xss})
    open_app(app_page, static_server_url)

    submit_profile(app_page, "xss-audit-target", expect_state="success")
    kg = app_page.locator(S.KNOWLEDGE_GRAPH)
    box = kg.bounding_box()
    if box:
        app_page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        kg.click()

    assert_dom_xss_clean(app_page)
    assert_no_runtime_errors(app_page)
