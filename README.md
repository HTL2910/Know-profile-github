# Know-profile-github

Công cụ web tĩnh thuần HTML/CSS/JS chạy hoàn toàn phía client, kế thừa phong cách GitHub Dark và trực quan hóa từ `github-repos-dashboard`, giúp phân tích bất kỳ GitHub profile công khai nào và gợi ý repository theo nhu cầu người dùng.

[![Trải nghiệm ngay — Live Web App](https://img.shields.io/badge/Live_Demo-Tr%E1%BA%A3i_nghi%E1%BB%87m_ngay-238636?style=for-the-badge&logo=githubpages&logoColor=white)](https://htl2910.github.io/Know-profile-github/)
[![Demo @Hathanhlong2002](https://img.shields.io/badge/Demo-%40Hathanhlong2002-1f6feb?style=for-the-badge&logo=github&logoColor=white)](https://htl2910.github.io/Know-profile-github/?user=Hathanhlong2002)
[![Demo @HTL2910](https://img.shields.io/badge/Demo-%40HTL2910-6e40c9?style=for-the-badge&logo=github&logoColor=white)](https://htl2910.github.io/Know-profile-github/?user=HTL2910)

- **Live Web App**: https://htl2910.github.io/Know-profile-github/
- **Demo trực tiếp (`@Hathanhlong2002`)**: https://htl2910.github.io/Know-profile-github/?user=Hathanhlong2002

## Ảnh minh họa thực tế (Live Evidence — `@Hathanhlong2002`)

Chụp từ giao diện mới (layout bám trái tràn màn hình `1600×960`, Knowledge Graph mở rộng đầy khung, avatar ngôn ngữ SVG và Drawer chi tiết song song — phân tích repository công khai của `@Hathanhlong2002`, 0 lỗi console):

### 1. Tổng quan hồ sơ chuyên môn, avatar ngôn ngữ & điểm mạnh
![Tổng quan hồ sơ Hathanhlong2002](docs/screenshots/hathanhlong2002-overview.png)

### 2. Knowledge Graph mở rộng đầy khung, bộ lọc nhu cầu & thẻ repository
![Knowledge Graph và danh sách repository Hathanhlong2002](docs/screenshots/hathanhlong2002-graph-and-repos.png)

### 3. Drawer chi tiết song song, phân bổ ngôn ngữ live & README an toàn
![Drawer chi tiết repository của Hathanhlong2002](docs/screenshots/hathanhlong2002-drawer.png)

### 4. Chế độ Kiến trúc (SVG) kiểu Archify & Xuất SVG / PNG / Archify JSON
![Sơ đồ kiến trúc 4 lớp kiểu Archify cho Hathanhlong2002](docs/screenshots/hathanhlong2002-arch-map.png)

## Tính năng chính

1. **Thu thập dữ liệu phía client (GitHub REST API v3)**
   - Nhập GitHub username, `@username` hoặc URL (`https://github.com/<user>`).
   - Tự động phân trang qua header `Link` (`per_page=100`) để lấy toàn bộ public repositories.
   - Hỗ trợ tùy chọn Personal Access Token (PAT) chỉ giữ trong bộ nhớ phiên để tăng rate limit lên 5000 req/giờ.
   - Hiển thị rõ ràng thông tin quota (`#rateLimitInfo`) và thông báo lỗi 404 / 401 / 403 / 429 / mất mạng.
   - Tải **lazy** `/readme` và `/languages` khi người dùng mở chi tiết một repository để tiết kiệm API quota.

2. **Phân tích hồ sơ chuyên môn & năng lực repository (Rule-based / Heuristic)**
   - Phân loại đa tín hiệu (`topics`, `name`, `description`, `language`, `readmeText`) qua 11 lĩnh vực phần mềm (`AI / ML & Data`, `Web / Frontend`, `Backend / API`, `Game / 3D & Graphics`, `Mobile`, `DevOps / Infra`, `CLI / Tooling`, `Bot / Automation`, `Security / Networking`, `Learning / Docs`, `Other`).
   - Nhận diện công nghệ (`Unity`, `Three.js`, `React`, `FastAPI`, `PyTorch`, `ONNX`, `AWS Bedrock`, `Docker`, `Playwright`, v.v.).
   - Tổng hợp chân dung developer (`archetype`, `summary`, lĩnh vực trọng tâm có trọng số ưu tiên repo tự viết hơn repo fork, xử lý sạch tài khoản `0` repo và `Organization`).
   - Đánh giá khả năng & điểm mạnh từng repository (Original vs Fork, Stars/Forks traction, tài liệu, Demo/Pages, License, trạng thái Archived).

3. **Khám phá theo nhu cầu & Trực quan hóa**
   - 5 chế độ lọc theo nhu cầu: **Tất cả**, **Học tập & Tham khảo**, **Sử dụng trực tiếp**, **Fork về cải tiến**, **Đóng góp / Nghiên cứu**, kèm bộ lọc Lĩnh vực, Ngôn ngữ, Nguồn gốc, Sắp xếp và Tìm kiếm tức thì (hỗ trợ bỏ dấu tiếng Việt).
   - Biểu đồ phân bổ lĩnh vực & ngôn ngữ theo màu nhận diện (Chart.js `4.4.1`), **Knowledge Graph** hai chế độ (**`Mạng lưới`** `vis-network 9.1.9` ↔ **`Kiến trúc (SVG)`** 4 lớp kiểu **Archify** trong `src/arch-map.js` có Trace Highlight, pan/zoom & nút **`Xuất SVG` / `Xuất PNG`**), nút **Mở rộng / Thu gọn**, cùng thumbnail **avatar SVG ngôn ngữ** ngoại tuyến (`src/lang-icons.js`), tự động chuyển sang DOM fallback nếu CDN bị chặn hoặc offline.
   - Hỗ trợ cả chế độ **Thẻ** & **Bảng** phân trang cho hồ sơ 1.000+ repository, giao diện bám trái tràn màn hình và Drawer chi tiết (`<dialog>`) mở song song bên phải trên màn hình rộng, hiển thị khả năng, điểm mạnh, điểm phù hợp nhu cầu, phân bổ ngôn ngữ live, README hỗ trợ HTML an toàn / bảng GFM và nút **`Xuất Archify JSON`** (chuẩn `showcase` v1 cho `archify` CLI).

4. **An toàn DOM & Bảo mật XSS**
   - Tuyệt đối không sử dụng `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` hay inline `on*` handlers.
   - Mọi chuỗi dữ liệu từ GitHub API và Markdown README được render an toàn qua `createElement` / `textContent`.
   - Mọi URL (`avatar_url`, `blog`, `html_url`, `homepage`, liên kết Markdown) đều qua `Sanitize.safeHttpUrl` (chặn `javascript:`, `data:`, `vbscript:`, `file:`) và gắn `rel="noopener noreferrer"`.

## Cấu trúc dự án

```text
Know-profile-github/
├── index.html                  # Giao diện chính & cấu trúc semantic
├── styles/
│   └── main.css                # Giao diện GitHub Dark, responsive table & modal drawer
├── src/
│   ├── sanitize.js             # Kiểm tra username/URL, safeHttpUrl, decodeBase64Utf8
│   ├── lang-icons.js           # SVG avatar nhận diện 30+ ngôn ngữ lập trình (zero-XSS)
│   ├── github-api.js           # Client gọi GitHub API, phân trang, cache, lazy enrichment
│   ├── analyzer.js             # Thuật toán phân loại domain, hồ sơ & gợi ý theo nhu cầu
│   ├── charts.js               # Biểu đồ Chart.js + DOM fallback khi offline
│   ├── graph.js                # Knowledge Graph vis-network (ResizeObserver) + DOM fallback
│   ├── arch-map.js             # Sơ đồ kiến trúc SVG 4 lớp, export SVG/PNG & Archify JSON spec
│   └── app.js                  # Controller giao diện, phân trang 1.000+ repo & Markdown renderer an toàn
├── tests/
│   ├── fixtures/               # Mock payload cho unit tests
│   ├── unit/                   # Kiểm thử đơn vị bằng Node test runner
│   └── e2e/                    # Kiểm thử E2E bằng pytest + Playwright
├── docs/
│   └── screenshots/            # Ảnh minh họa thực tế (Live Evidence)
└── .github/workflows/
    └── pages.yml               # Triển khai tự động lên GitHub Pages
```

## Chạy cục bộ & Kiểm thử

- **Chạy web tĩnh cục bộ:**
  ```bash
  python -m http.server 8080
  ```
  Sau đó mở `http://localhost:8080/` (hoặc `http://localhost:8080/?user=HTL2910`).

- **Chạy Unit Tests (Node.js):**
  ```bash
  node --test tests/unit/*.test.js
  ```

- **Chạy E2E Tests (Python pytest + Playwright):**
  ```bash
  pytest tests/e2e -m "not live"
  ```

## Triển khai GitHub Pages

Workflow `.github/workflows/pages.yml` tự động đóng gói `index.html`, `styles/` và `src/` vào `_site/` (loại trừ `tests/`) và triển khai lên GitHub Pages khi push lên nhánh `main` hoặc `master` (yêu cầu Settings → Pages → Source: **GitHub Actions**).
