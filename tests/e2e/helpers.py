from __future__ import annotations

import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, unquote, urlparse
from weakref import WeakKeyDictionary

from playwright.sync_api import Locator, Page, Route

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"

CORS_HEADERS: dict[str, str] = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Authorization, Content-Type, X-GitHub-Api-Version",
    "Access-Control-Expose-Headers": (
        "ETag, Link, Location, Retry-After, X-GitHub-OTP, "
        "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Used, "
        "X-RateLimit-Resource, X-RateLimit-Reset, X-OAuth-Scopes, "
        "X-Accepted-OAuth-Scopes, X-Poll-Interval, X-GitHub-Media-Type, "
        "X-GitHub-SSO, X-GitHub-Request-Id"
    ),
}

_PAGE_COLLECTORS: WeakKeyDictionary[Page, dict[str, list[str]]] = WeakKeyDictionary()


def resolve_base_dir() -> Path:
    override = os.environ.get("KNOW_PROFILE_BASE_DIR")
    if override:
        return Path(override).resolve()
    return Path(__file__).resolve().parents[2]


_FIXTURE_ANCHOR_UTC = datetime(2026, 11, 28, 0, 0, 0, tzinfo=timezone.utc)
_RECENT_WINDOW_START_UTC = datetime(2026, 10, 1, 0, 0, 0, tzinfo=timezone.utc)
_RECENT_WINDOW_END_UTC = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)


def _refresh_recent_timestamp(raw: Any, now_utc: datetime) -> Any:
    if not isinstance(raw, str) or not raw:
        return raw
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return raw
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    if _RECENT_WINDOW_START_UTC <= dt <= _RECENT_WINDOW_END_UTC:
        delta = _FIXTURE_ANCHOR_UTC - dt
        shifted = now_utc - delta
        return shifted.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return raw


def _refresh_recent_fixture_dates(data: dict[str, Any]) -> dict[str, Any]:
    now_utc = datetime.now(timezone.utc)
    if now_utc <= _FIXTURE_ANCHOR_UTC:
        return data

    def _update_obj(obj: Any) -> None:
        if not isinstance(obj, dict):
            return
        for key in ("pushed_at", "updated_at"):
            if key in obj:
                obj[key] = _refresh_recent_timestamp(obj[key], now_utc)

    _update_obj(data.get("profile"))
    repos = data.get("repos")
    if isinstance(repos, list):
        for repo in repos:
            _update_obj(repo)
    pages = data.get("pages")
    if isinstance(pages, dict):
        for page_items in pages.values():
            if isinstance(page_items, list):
                for repo in page_items:
                    _update_obj(repo)
    return data


def load_fixture(filename: str) -> dict[str, Any]:
    path = FIXTURES_DIR / filename
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        return _refresh_recent_fixture_dates(data)
    return data


def register_page_collectors(page: Page, collectors: dict[str, list[str]]) -> None:
    _PAGE_COLLECTORS[page] = collectors


def get_collectors(page: Page) -> dict[str, list[str]]:
    return _PAGE_COLLECTORS.get(
        page,
        {"page_errors": [], "console_errors": [], "dialogs": []},
    )


def _build_rate_headers(overrides: dict[str, str] | None = None) -> dict[str, str]:
    future_reset = str(int(time.time()) + 1800)
    headers = {
        "Content-Type": "application/json; charset=utf-8",
        **CORS_HEADERS,
        "X-RateLimit-Limit": "60",
        "X-RateLimit-Remaining": "55",
        "X-RateLimit-Resource": "core",
        "X-RateLimit-Reset": future_reset,
    }
    if overrides:
        for k, v in overrides.items():
            headers[k] = future_reset if k.lower() == "x-ratelimit-reset" and str(v) == "<dynamic>" else str(v)
    return headers


def install_github_routes(
    page: Page,
    scenarios: dict[str, Any],
    *,
    default_rate_limit: dict[str, str] | None = None,
    pat_validator: Callable[[str], bool] | None = None,
    errors_data: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Intercept https://api.github.com/** and dispatch deterministic scenario responses."""
    err_catalog = errors_data if errors_data is not None else load_fixture("errors.json")
    captured_requests: list[dict[str, Any]] = []

    def _lookup_by_login(login: str) -> dict[str, Any] | None:
        key = login.lower()
        for sc_key, sc_val in scenarios.items():
            if sc_key.lower() == key:
                return sc_val
            if isinstance(sc_val, dict):
                prof = sc_val.get("profile")
                if isinstance(prof, dict) and str(prof.get("login", "")).lower() == key:
                    return sc_val
        return scenarios.get("*")

    def _lookup_by_uid(uid: str) -> dict[str, Any] | None:
        for sc_val in scenarios.values():
            if isinstance(sc_val, dict):
                prof = sc_val.get("profile")
                if isinstance(prof, dict) and str(prof.get("id", "")) == uid:
                    return sc_val
        return None

    def _fulfill_json(route: Route, status: int, body: Any, headers: dict[str, str] | None = None) -> None:
        merged = _build_rate_headers(default_rate_limit)
        if headers:
            merged.update({k: str(v) for k, v in headers.items()})
        route.fulfill(
            status=status,
            headers=merged,
            body=json.dumps(body, ensure_ascii=False),
        )

    def _fulfill_error(route: Route, err_spec: dict[str, Any]) -> None:
        _fulfill_json(
            route,
            int(err_spec.get("status", 500)),
            err_spec.get("body", {"message": "Error"}),
            err_spec.get("headers"),
        )

    def _handle(route: Route) -> None:
        req = route.request
        parsed = urlparse(req.url)
        path = parsed.path.rstrip("/") or "/"
        query = {k: v[0] if len(v) == 1 else v for k, v in parse_qs(parsed.query).items()}
        headers = {k.lower(): v for k, v in req.headers.items()}

        captured_requests.append(
            {
                "method": req.method,
                "url": req.url,
                "path": path,
                "query": query,
                "headers": headers,
            }
        )

        if req.method.upper() == "OPTIONS":
            route.fulfill(status=204, headers=CORS_HEADERS, body="")
            return

        auth_header = headers.get("authorization", "")
        if pat_validator is not None and auth_header.lower().startswith("bearer "):
            token = auth_header.split(" ", 1)[1].strip()
            if not pat_validator(token):
                _fulfill_error(route, err_catalog["401_bad_pat"])
                return

        if path == "/user":
            if auth_header.lower().startswith("bearer "):
                token = auth_header.split(" ", 1)[1].strip()
                if pat_validator is None or pat_validator(token):
                    _fulfill_json(
                        route,
                        200,
                        {"login": "pat-owner", "id": 990011, "type": "User", "name": "PAT Owner"},
                    )
                    return
            _fulfill_error(route, err_catalog["401_bad_pat"])
            return

        parts = [p for p in path.split("/") if p]

        if len(parts) == 2 and parts[0] == "users":
            login = unquote(parts[1])
            sc = _lookup_by_login(login)
            if sc is None:
                _fulfill_error(route, err_catalog["404_user"])
                return
            if sc.get("abort"):
                route.abort("failed")
                return
            if sc.get("error"):
                _fulfill_error(route, sc["error"])
                return
            _fulfill_json(route, 200, sc["profile"], sc.get("rate_limit"))
            return

        if len(parts) == 3 and parts[2] == "repos" and parts[0] in ("users", "user"):
            ident = unquote(parts[1])
            sc = _lookup_by_login(ident) if parts[0] == "users" else _lookup_by_uid(ident)
            if sc is None:
                _fulfill_error(route, err_catalog["404_user"])
                return
            if sc.get("abort"):
                route.abort("failed")
                return
            if sc.get("repos_error"):
                _fulfill_error(route, sc["repos_error"])
                return
            if sc.get("error"):
                _fulfill_error(route, sc["error"])
                return

            resp_headers = dict(sc.get("rate_limit") or {})
            if "pages" in sc:
                pages: dict[str, list[dict[str, Any]]] = sc["pages"]
                page_num = int(query.get("page", "1"))
                total_pages = len(pages)
                uid = sc["profile"]["id"]
                items = pages.get(str(page_num), [])
                link_parts: list[str] = []
                if page_num < total_pages:
                    link_parts.append(
                        f'<https://api.github.com/user/{uid}/repos?per_page=100&page={page_num + 1}&sort=updated>; rel="next"'
                    )
                    link_parts.append(
                        f'<https://api.github.com/user/{uid}/repos?per_page=100&page={total_pages}&sort=updated>; rel="last"'
                    )
                elif total_pages > 1:
                    link_parts.append(
                        f'<https://api.github.com/user/{uid}/repos?per_page=100&page={page_num - 1}&sort=updated>; rel="prev"'
                    )
                    link_parts.append(
                        f'<https://api.github.com/user/{uid}/repos?per_page=100&page=1&sort=updated>; rel="first"'
                    )
                if link_parts:
                    resp_headers["Link"] = ", ".join(link_parts)
                _fulfill_json(route, 200, items, resp_headers)
                return

            _fulfill_json(route, 200, sc.get("repos", []), resp_headers)
            return

        if len(parts) == 4 and parts[0] == "repos" and parts[3] == "readme":
            owner = unquote(parts[1])
            repo_name = unquote(parts[2])
            sc = _lookup_by_login(owner)
            if sc is None:
                _fulfill_error(route, err_catalog["404_readme"])
                return
            if sc.get("readme_error"):
                _fulfill_error(route, sc["readme_error"])
                return
            readme_obj = sc.get("readmes", {}).get(repo_name)
            if readme_obj is None:
                _fulfill_error(route, err_catalog["404_readme"])
                return
            _fulfill_json(route, 200, readme_obj, sc.get("rate_limit"))
            return

        if len(parts) == 4 and parts[0] == "repos" and parts[3] == "languages":
            owner = unquote(parts[1])
            repo_name = unquote(parts[2])
            sc = _lookup_by_login(owner)
            if sc is None:
                _fulfill_json(route, 200, {})
                return
            if sc.get("languages_error"):
                _fulfill_error(route, sc["languages_error"])
                return
            langs = sc.get("languages", {}).get(repo_name, {})
            _fulfill_json(route, 200, langs, sc.get("rate_limit"))
            return

        _fulfill_error(route, err_catalog["404_user"])

    page.route("https://api.github.com/**", _handle)
    return captured_requests


def block_cdns(page: Page, domains: tuple[str, ...] = ("cdn.jsdelivr.net", "unpkg.com")) -> None:
    for domain in domains:
        page.route(f"https://{domain}/**", lambda r: r.abort("failed"))


def stub_cdns_empty(page: Page, domains: tuple[str, ...] = ("cdn.jsdelivr.net", "unpkg.com")) -> None:
    for domain in domains:
        page.route(
            f"https://{domain}/**",
            lambda r: r.fulfill(
                status=200,
                headers={"Content-Type": "application/javascript; charset=utf-8"},
                body="/* CDN offline stub */\n",
            ),
        )


class S:
    """Stable DOM & UI selectors defined in PROJECT.md § Section 2."""

    USERNAME_INPUT = "#usernameInput"
    TOKEN_INPUT = "#tokenInput"
    ANALYZE_BTN = "#analyzeBtn"
    REFRESH_BTN = "#refreshBtn"
    STATUS_BANNER = "#statusBanner"
    RATE_LIMIT_INFO = "#rateLimitInfo"

    PROFILE_SECTION = "#profileSection"
    PROFILE_NAME = "#profileName"
    PROFILE_HANDLE = "#profileHandle"
    PROFILE_BIO = "#profileBio"
    PROFILE_ARCHETYPE = "#profileArchetype"
    PROFILE_SUMMARY = "#profileSummary"
    PROFILE_DOMAINS = "#profileDomains"
    PROFILE_STRENGTHS = "#profileStrengths"
    PROFILE_STATS = "#profileStats"

    NEED_ALL = '[data-need="all"]'
    NEED_LEARNING = '[data-need="learning"]'
    NEED_USE = '[data-need="use"]'
    NEED_FORK = '[data-need="fork"]'
    NEED_CONTRIBUTE = '[data-need="contribute"]'

    DOMAIN_FILTER = "#domainFilter"
    LANGUAGE_FILTER = "#languageFilter"
    ORIGIN_FILTER = "#originFilter"
    SORT_SELECT = "#sortSelect"
    SEARCH_INPUT = "#searchInput"

    DOMAIN_CHART = "#domainChart"
    LANGUAGE_CHART = "#languageChart"
    KNOWLEDGE_GRAPH = "#knowledgeGraph"

    REPO_COUNT = "#repoCount"
    REPO_TABLE_BODY = "#repoTableBody"
    REPO_ITEM = '[data-testid="repo-item"]'
    INSPECT_REPO_BTN = '[data-testid="inspect-repo-btn"]'

    REPO_DRAWER = "#repoDrawer"
    DRAWER_README = "#drawerReadme"
    CLOSE_DRAWER_BTN = "#closeDrawerBtn"


def open_app(page: Page, base_url: str, query: str = "") -> None:
    suffix = f"?{query.lstrip('?')}" if query else ""
    page.goto(f"{base_url}/{suffix}", wait_until="domcontentloaded")
    page.locator(S.USERNAME_INPUT).wait_for(state="visible", timeout=10000)


def wait_for_status(page: Page, expected_state: str, timeout: int = 10000) -> str:
    page.wait_for_function(
        """([sel, target]) => {
            const el = document.querySelector(sel);
            return el && el.getAttribute('data-state') === target;
        }""",
        arg=[S.STATUS_BANNER, expected_state],
        timeout=timeout,
    )
    return page.locator(S.STATUS_BANNER).inner_text().strip()


def wait_for_refresh_or_submit(
    page: Page,
    trigger: Callable[[], None],
    *,
    expect_state: str = "success",
    captured_requests: list[dict[str, Any]] | None = None,
    min_new_requests: int = 0,
    timeout: int = 10000,
) -> str:
    """Invoke a submit/refresh trigger without racing on a pre-existing data-state."""
    before_get_count = (
        len([r for r in captured_requests if r.get("method") == "GET"])
        if captured_requests is not None
        else 0
    )
    prev_state = page.locator(S.STATUS_BANNER).get_attribute("data-state")

    page.evaluate(
        """(sel) => {
            const el = document.querySelector(sel);
            window.__kpBannerMutated = false;
            if (window.__kpBannerObs) {
                try { window.__kpBannerObs.disconnect(); } catch (_) {}
            }
            if (!el) return;
            const obs = new MutationObserver(() => {
                window.__kpBannerMutated = true;
            });
            obs.observe(el, {
                attributes: true,
                attributeFilter: ['data-state'],
                childList: true,
                characterData: true,
                subtree: true,
            });
            window.__kpBannerObs = obs;
        }""",
        S.STATUS_BANNER,
    )

    try:
        trigger()
        deadline = time.monotonic() + (timeout / 1000.0)

        if captured_requests is not None and min_new_requests > 0:
            target_count = before_get_count + min_new_requests
            while len([r for r in captured_requests if r.get("method") == "GET"]) < target_count:
                if time.monotonic() >= deadline:
                    current_count = len([r for r in captured_requests if r.get("method") == "GET"])
                    raise TimeoutError(
                        f"Timed out waiting for {min_new_requests} new GET requests "
                        f"(had {before_get_count}, now {current_count})"
                    )
                page.wait_for_timeout(20)
        elif prev_state == expect_state:
            settle_deadline = min(deadline, time.monotonic() + 0.15)
            while time.monotonic() < settle_deadline:
                if page.evaluate("() => Boolean(window.__kpBannerMutated)"):
                    break
                page.wait_for_timeout(15)

        remaining_ms = max(500, int((deadline - time.monotonic()) * 1000))
        return wait_for_status(page, expect_state, timeout=remaining_ms)
    finally:
        page.evaluate(
            """() => {
                if (window.__kpBannerObs) {
                    try { window.__kpBannerObs.disconnect(); } catch (_) {}
                    window.__kpBannerObs = null;
                }
            }"""
        )


def submit_profile(
    page: Page,
    username_or_url: str,
    *,
    token: str | None = None,
    via_enter: bool = False,
    expect_state: str | None = "success",
    captured_requests: list[dict[str, Any]] | None = None,
    min_new_requests: int = 0,
    timeout: int = 10000,
) -> str | None:
    if token is not None:
        page.locator(S.TOKEN_INPUT).fill(token)
    username_box = page.locator(S.USERNAME_INPUT)
    username_box.fill(username_or_url)

    def _trigger() -> None:
        if via_enter:
            username_box.press("Enter")
        else:
            page.locator(S.ANALYZE_BTN).click()

    if expect_state is not None:
        return wait_for_refresh_or_submit(
            page,
            _trigger,
            expect_state=expect_state,
            captured_requests=captured_requests,
            min_new_requests=min_new_requests,
            timeout=timeout,
        )
    _trigger()
    return None


def get_repo_items(page: Page) -> Locator:
    return page.locator(S.REPO_ITEM)


def get_repo_count_number(page: Page) -> int:
    text = page.locator(S.REPO_COUNT).inner_text().strip()
    match = re.search(r"\d+", text)
    assert match is not None, f"Expected numeric count in #repoCount, got {text!r}"
    return int(match.group(0))


def get_select_options(page: Page, selector: str) -> list[dict[str, str]]:
    return page.eval_on_selector(
        selector,
        """(el) => Array.from(el.options).map(o => ({
            value: o.value,
            label: (o.textContent || '').trim()
        }))""",
    )


def select_option_tolerant(page: Page, selector: str, desired: str) -> str:
    """Select an <option> by exact value, case-insensitive value, or label substring."""
    options = get_select_options(page, selector)
    desired_low = desired.strip().lower()
    chosen_value: str | None = None

    for opt in options:
        if opt["value"] == desired:
            chosen_value = opt["value"]
            break
    if chosen_value is None:
        for opt in options:
            if opt["value"].lower() == desired_low or opt["label"].lower() == desired_low:
                chosen_value = opt["value"]
                break
    if chosen_value is None:
        for opt in options:
            if desired_low in opt["value"].lower() or desired_low in opt["label"].lower():
                chosen_value = opt["value"]
                break

    assert chosen_value is not None, (
        f"Option matching {desired!r} not found in {selector}; available: {options}"
    )
    page.locator(selector).select_option(chosen_value)
    return chosen_value


def is_drawer_visible(page: Page) -> bool:
    drawer = page.locator(S.REPO_DRAWER)
    if drawer.count() == 0:
        return False
    return bool(
        page.eval_on_selector(
            S.REPO_DRAWER,
            """(el) => {
                if (el.hasAttribute('hidden')) return false;
                if (el.getAttribute('aria-hidden') === 'true') return false;
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
            }""",
        )
    )


def open_repo_drawer(
    page: Page,
    repo_name_substring: str | None = None,
    *,
    index: int = 0,
    timeout: int = 10000,
) -> Locator:
    items = get_repo_items(page)
    count = items.count()
    assert count > 0, "Cannot open repo drawer: zero [data-testid='repo-item'] rendered"

    target_item: Locator | None = None
    if repo_name_substring is not None:
        needle = repo_name_substring.lower()
        for idx in range(count):
            candidate = items.nth(idx)
            if needle in candidate.inner_text().lower():
                target_item = candidate
                break
        assert target_item is not None, f"Repo item containing {repo_name_substring!r} not found"
    else:
        target_item = items.nth(index)

    btn = target_item.locator(S.INSPECT_REPO_BTN)
    if btn.count() > 0:
        btn.first.click()
    else:
        target_item.click()

    page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            if (!el || el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        }""",
        arg=S.REPO_DRAWER,
        timeout=timeout,
    )
    return page.locator(S.REPO_DRAWER)


def close_repo_drawer(page: Page, timeout: int = 5000) -> None:
    page.locator(S.CLOSE_DRAWER_BTN).click()
    page.wait_for_function(
        """(sel) => {
            const el = document.querySelector(sel);
            if (!el) return true;
            if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true;
            const st = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return st.display === 'none' || st.visibility === 'hidden' || r.width === 0 || r.height === 0;
        }""",
        arg=S.REPO_DRAWER,
        timeout=timeout,
    )


def get_visual_state(page: Page, selector: str) -> dict[str, Any]:
    """Inspect a visualization container (canvas or sibling/child fallback)."""
    return page.evaluate(
        """(sel) => {
            const el = document.querySelector(sel);
            if (!el) return { exists: false, visible: false, width: 0, height: 0, text: '' };
            const rect = el.getBoundingClientRect();
            const st = getComputedStyle(el);
            const selfVisible = st.display !== 'none' && st.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
            const parent = el.parentElement;
            const parentRect = parent ? parent.getBoundingClientRect() : { width: 0, height: 0 };
            const parentText = parent ? (parent.innerText || '').trim() : '';
            const selfText = (el.innerText || '').trim();
            const hasCanvas = el.tagName === 'CANVAS' || el.querySelector('canvas') !== null;
            return {
                exists: true,
                selfVisible,
                width: rect.width,
                height: rect.height,
                parentWidth: parentRect.width,
                parentHeight: parentRect.height,
                hasCanvas,
                text: selfText || parentText,
            };
        }""",
        selector,
    )


def assert_no_runtime_errors(page: Page, *, allow_network_status_noise: bool = False) -> None:
    collectors = get_collectors(page)
    assert collectors["page_errors"] == [], f"Uncaught page errors: {collectors['page_errors']}"
    assert collectors["dialogs"] == [], f"Unexpected dialogs: {collectors['dialogs']}"
    assert page.evaluate("window.__xss === undefined"), "XSS canary window.__xss was mutated!"
    assert page.evaluate("window.__xssTriggered") == [], "window.__xssTriggered was populated!"

    if allow_network_status_noise:
        unexpected = [
            msg
            for msg in collectors["console_errors"]
            if not any(
                marker in msg
                for marker in (
                    "Failed to load resource",
                    "ERR_FAILED",
                    "status of 401",
                    "status of 403",
                    "status of 404",
                    "status of 429",
                )
            )
        ]
        assert unexpected == [], f"Unexpected console errors: {unexpected}"
    else:
        assert collectors["console_errors"] == [], f"Console errors: {collectors['console_errors']}"


def assert_dom_xss_clean(page: Page) -> None:
    assert page.evaluate("window.__xss === undefined"), "window.__xss was mutated!"
    assert page.evaluate("window.__xssTriggered") == [], "window.__xssTriggered non-empty!"

    audit = page.evaluate(
        """() => {
            const containers = ['#profileSection', '#repoTableBody', '#repoDrawer', '#statusBanner', '#knowledgeGraph'];
            const injectedScripts = [];
            for (const sel of containers) {
                const root = document.querySelector(sel);
                if (root && root.querySelectorAll('script').length > 0) {
                    injectedScripts.push(sel);
                }
            }
            const inlineHandlers = document.querySelectorAll(
                '[onclick], [onerror], [onload], [onmouseover], [onfocus], [onmouseenter]'
            ).length;
            const badImg = document.querySelectorAll('img[src="x"]').length;
            const badIframes = Array.from(document.querySelectorAll('iframe')).map(f => f.getAttribute('src') || '');

            const unsafeUrls = [];
            for (const el of document.querySelectorAll('a[href], img[src], iframe[src]')) {
                const raw = (el.getAttribute('href') || el.getAttribute('src') || '').trim();
                const lower = raw.toLowerCase();
                if (
                    lower.startsWith('javascript:') ||
                    lower.startsWith('data:') ||
                    lower.startsWith('vbscript:')
                ) {
                    unsafeUrls.push({ tag: el.tagName, attr: raw });
                }
            }

            const missingRel = [];
            for (const sel of ['#profileSection', '#repoTableBody', '#repoDrawer']) {
                const root = document.querySelector(sel);
                if (!root) continue;
                for (const a of root.querySelectorAll('a[target="_blank"]')) {
                    const rel = (a.getAttribute('rel') || '').toLowerCase().split(/\\s+/);
                    if (!rel.includes('noopener') || !rel.includes('noreferrer')) {
                        missingRel.push({ href: a.getAttribute('href'), rel: a.getAttribute('rel') });
                    }
                }
            }

            return { injectedScripts, inlineHandlers, badImg, badIframes, unsafeUrls, missingRel };
        }"""
    )

    assert audit["injectedScripts"] == [], f"Injected <script> in containers: {audit['injectedScripts']}"
    assert audit["inlineHandlers"] == 0, f"Found inline on* handlers: {audit['inlineHandlers']}"
    assert audit["badImg"] == 0, f"Found injected img[src='x']: {audit['badImg']}"
    assert audit["badIframes"] == [], f"Found injected <iframe>: {audit['badIframes']}"
    assert audit["unsafeUrls"] == [], f"Unsafe URI schemes in DOM: {audit['unsafeUrls']}"
    assert audit["missingRel"] == [], f"Links missing rel='noopener noreferrer': {audit['missingRel']}"


def assert_no_bad_literals(text: str, *, allow_repo_null_name: bool = False) -> None:
    assert "NaN" not in text, f"Unexpected 'NaN' in text: {text!r}"
    assert "Infinity" not in text, f"Unexpected 'Infinity' in text: {text!r}"
    assert "undefined" not in text.lower(), f"Unexpected 'undefined' in text: {text!r}"
    cleaned = text.replace("null-everything-fork", "") if allow_repo_null_name else text
    assert re.search(r"\bnull\b", cleaned) is None, f"Unexpected standalone 'null' in text: {text!r}"
