# BhoomiSense interface and local verification

## Scope

The existing app rendered sign-in as its public entry point. Signed-in views were selected with React state. The audit traced the rendering path from `src/main.jsx` and `src/App.jsx` through authentication, session rechecks, crop prediction, weather, sensor polling, local file processing, the assistant and the separate admin session. Before editing, the baseline was captured with an isolated SQLite database. No dashboards, stats or testimonials were invented for public marketing.

The implementation covered the design foundation, public site, workspace navigation, tools, authentication, assistant, responsive review and regression tests. The previous source had no independent profile or settings routes. Account identity, sign-out, language and theme are available through navigation. Dormant components remain untouched.

## Design system

The CSS custom properties in `src/index.css` are the source of truth. `tailwind.config.js` references these properties for color, typography and radii. The active interface uses React, Tailwind, scoped CSS, Lucide icons from the installed `react-icons/lu` package, and Recharts. Material UI and Redux Toolkit are installed but unused in the active render tree. No second theme provider, new state store or npm dependency was added. A future MUI control should reuse the same semantic properties and respond to the root theme.

| Area | Implementation |
| --- | --- |
| Brand | Forest green navigation, sage surfaces, warm paper background and lime primary emphasis. The sprout mark is also the favicon. |
| Color | Use `--ink`, `--muted`, `--surface`, `--paper`, `--soft`, `--line`, `--primary`, `--on-primary` for the shell. Use danger, warning and sky foreground/background pairs for states. Metric colors have dark variants. |
| Typography | Locally hosted Manrope headings, Inter body, italic Lora display accents and Noto Sans Devanagari. The fluid title scale runs from 1.8 to 2.45 rem. Controls use legible sizes on narrow screens. |
| Grid | The spacing scale starts at 4 px. Panels use `--pad`, grids use `--gap`, and page edges use `--gutter`. The workspace content caps at 95 rem. |
| Shape and elevation | Use `--radius-sm`, `--radius` and `--radius-lg` for controls, panels and feature imagery. Reserve `--float` for overlays. |
| Motion | 150 ms control feedback and 280 ms entrances. Reduced-motion users avoid transitions, smooth scrolling and animated skeletons. Chart data changes render immediately. |
| Responsive layout | Below 741 px compact public layouts take over. At 900 px and below the desktop rail becomes bottom tabs and a More dialog. Up to 1050 px the desktop rail starts collapsed. Tool panels also respond to their own container widths. |
| Accessibility | Visible keyboard focus, skip links, accessible names matching visible controls, labeled inputs, native modal focus containment, status announcements, chart summaries and text alternatives to voice. |

`Brand`, `PageHeading`, `Preferences`, `Loading`, `SensorCard`, shared button classes and `.panel` provide reusable building blocks. `usePreference` handles language and appearance without requiring storage access. The public landing, form, admin and assistant experiences share semantic tokens. Do not encode sensor status through color alone.

## Screens and data

| Screen | What changed and what stays connected |
| --- | --- |
| Landing | A responsive farm photograph, manual slide controls, illustrated tools, workflow previews, how-to steps, FAQs, footer, social sharing metadata and app icons. The public page makes no API requests. |
| Sign-in and registration | Photo layout on desktop, compact form on phones, password visibility, native validation, server errors and language/theme controls. Existing login, registration, verification and invalidation routes remain intact. |
| Dashboard | Quick actions, shared sensor source, readings and clock, shortcuts to planning and weather, latest recommendation from this session and notification access. |
| Sensor monitoring | Up to 50 stored readings, line, bar and area views, metric toggles, 24-hour, 7-day and 30-day ranges, recent values and averages. The backend caps history, so a selected range may be only partially covered. |
| Crop recommendation | Grouped season, area, N, P, K, pH, temperature and seasonal rainfall fields, unit hints, progress and result summaries with available yield and fertilizer guidance. Humidity remains in weather because the crop endpoint does not accept it. |
| Soil Health Card | Local photo and PDF import, review, units and confirmation. No crop fields are changed by OCR before confirmation. |
| District sowing, mandi and ROI | Contextual shortcuts, prerequisite guidance, recommendations retained when switching tools, local weather risks, wholesale quotes and cost/yield scenarios. Estimates remain subject to user inputs. |
| Health check | Crop selection, camera and file input, framing guidance, local model screening for supported crops, inconclusive and retake paths, checklists and user-reported damage. |
| Weather and notifications | City selection and disambiguation, forecast detail and source, recoverable errors and empty notification handling. No synthetic alerts. |
| Assistant | Modal conversation with suggestions, text entry, editable voice transcripts, 11 language choices, playback and typed fallback. Keeps existing prediction context handling. |
| Admin | Search and summaries, masked phones, accessible detail drawer, owner-only access, lock and unlock, block, unblock and password-confirmed deletion. The temporary admin token remains in memory. |

Public anchors are `#home`, `#features`, `#how` and `#faq`. Account views use `#signin` and `#register`. Signed-in views use `#dashboard`, `#sensors`, `#recommendation`, `#soil`, `#sowing`, `#mandi`, `#roi`, `#crop-health`, `#weather`, `#notifications` and `#admin`. Private information is never placed into route fragments or metadata. Auth and private screens request no indexing. Session verification and server permissions still enforce access.

Sensor polling runs every five seconds on visible monitoring pages and skips overlapping requests. Old readings remain identifiable on failure. As a UI precaution, readings at least 30 minutes old or with an unreliable timestamp are excluded from Quick fill. This does not imply the ESP32 is offline. The API has no tank level, so that field stays unavailable. The request and response contracts, server authorization, model, PostgreSQL/Neon schema and migrations are unchanged.

## File inventory

Paths below are relative to `frontend/`.

- Updated shell and design foundation in `index.html`, `tailwind.config.js`, `src/main.jsx`, `src/App.jsx` and `src/index.css`. Added `src/preferences.js`.
- Added `src/components/Interface.jsx`, `Landing.jsx`, `Landing.css`, `Workspace.css`, `Dashboard.css`, `CropPlanning.css`, `FieldTools.css`, `Auth.css` and `Assistant.css`.
- Updated components in the same folder including `Brand.jsx`, `Hero.jsx`, `DashboardPage.jsx`, `SensorOverview.jsx`, `SensorCard.jsx`, `sensorMetrics.js`, `DetailedSensorChart.jsx`, `RecentActivity.jsx` and `RainwaterTank.jsx`.
- Updated `CropRecommendation.jsx`, `SoilCardScanner.jsx`, `SowingPlanner.jsx`, `MandiPrices.jsx`, `CropProfitability.jsx`, `CropHealthCheck.jsx`, `CropHealthPhoto.jsx`, `WeatherForecast.jsx`, `NotificationPage.jsx`, `LoginPage.jsx`, `Chatbot.jsx`, `AdminDashboard.jsx` and `AdminDashboard.css`.
- Added `public/sprout.svg`, `app-{180,192,512}.png`, `site.webmanifest`, `bhoomisense-social.jpg`, `sunrise-{960,1600,2000}.webp`, `farm-tools.webp`, `tools-512.webp`, `fields-720.webp` and the four WOFF2 files with their licenses under `public/type/`. The new sunrise image and tool illustrations are generated artwork. The smaller field photograph uses the existing project image.
- Added this guide as `DESIGN.md`. Test screenshots, audit reports, disposable fixtures and preview utilities stay outside the repository.

## Local verification

Run `npm.cmd run lint` and `npm.cmd run build` in the frontend. For development, start the project's existing Flask app with a local database on port 5000 and use `npm.cmd run dev`. The Vite server proxies the API and prediction routes. The review launcher instead serves the built interface and Flask on a single loopback port with its own SQLite file and no production credentials.

- Production build and ESLint passed. The entry script is about 263 kB minified and 79 kB gzipped. Vite warns about the on-demand PDF.js chunk of roughly 508 kB. The chart, scan, inference and PDF workloads are loaded separately. First use of OCR and photo screening can still be slow on resource-constrained devices.
- All 22 backend unit tests passed with `python -m unittest discover -s backend/tests` from the repository root in the project environment.
- Local Chrome covered 390 × 844, 768 × 1024, 1440 × 990 and 1920 × 1080. The main workflow suite recorded 64 passed checks and 160 signed-in and authentication captures, with no horizontal overflow, browser errors or warnings. Signed-out navigation, slides, tool dialogs, language, theme, sign-in and registration links passed at all four sizes.
- Separate checks verified registration, session restore, sign-out and repeat login, sensor loading and recovery, empty, stale and invalid payloads, chart controls, protection of manual crop inputs and assistant retry. Admin review used disposable users at all four sizes. It verified access restrictions, owner protection, lock, unlock, search, hidden phone numbers, blocking, revoked sessions, unblocking and password checks for deletion.
- The local crop model and Flask assistant fallback responded. Seven local photo inference cases covered five supported crops and uncertain matches. Scanner checks covered photos, text PDFs and scanned PDFs, unit confirmation and local processing. Additional coverage included weather location selection, unavailable providers, sowing, market results, three-crop comparison and ROI calculations. Provider data and Web Speech devices were simulated in dedicated tests only.
- 29 public and account states and 26 workspace states had zero reported automated axe violations after the mobile label fix. Some contrast checks required visual review. Automated tests do not certify WCAG compliance.

### Performance measurements

Lighthouse 12.8.2 measured the public homepage from a local, compressed production snapshot. Results below use the last build. A prior pass scored 91 on mobile and 98 on desktop for performance. Lab scores can fluctuate.

| Device | Performance | Accessibility | Best practices | SEO | Largest contentful paint | Total blocking time | Layout shift |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mobile | 91 | 100 | 100 | 100 | 3.40 s | 42.5 ms | 0 |
| Desktop | 100 | 100 | 100 | 100 | 0.77 s | 0 ms | 0 |

The public hero is preloaded only on signed-out public routes. Smaller WebP variants reduce transfer for the tool illustrations and how-to section. Mobile loading remains the biggest improvement opportunity. These measurements cover the public entry point only. Authenticated pages were exercised with functional and accessibility tests. Private pages have no SEO target.

## Limits of verification

No production records, live admin accounts, remote database or deployment configuration were used. Live weather, mandi, remote AI availability, physical ESP32 devices, cameras, microphones and speaker quality remain unverified. Checks ran in Chrome with emulated sizes. Safari, Firefox, physical devices and a dedicated screen-reader review remain outstanding. The Hindi interface retains some English secondary text, model guidance, speech errors and provider messages. Recommendations and crop health results are estimates. The tests verify software behavior, not agricultural accuracy.

In this local workspace, the sibling `work/ux-review` folder contains `Review.html`, preview instructions, Chrome captures and Lighthouse reports. Local test harnesses are in `work/browser-check` and `work/ux-audit`. They are separate from the application bundle.
