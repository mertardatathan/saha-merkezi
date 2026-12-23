# Saha Merkezi Pro — UI/UX Pro Max Design System (`MASTER.md`)

> **Version:** 2.0  
> **Product:** Saha Merkezi (`TurfManagementSystem`) — Artificial Turf Pitch Booking, Tactical Squad Builder, Player Matchmaking & Tournament Platform  
> **Design System Methodology:** UI/UX Pro Max (Athletic Bento & Clean SaaS Hybrid)  
> **Supported Modes:** Light Mode (Default) + Dark Mode (`[data-theme="dark"]`)

---

## 1. Visual Direction & Layout Architecture

- **Pattern:** Compact Contextual Hero Strip + Bento KPI Telemetry Row + Modular Section Cards + Responsive 12-Column Form Grids + Structured 2D Tactical Pitch Board.
- **Anti-Pattern Eliminations from v1.0:**
  - Removed raw full-bleed `/halisaha-bg.jpg` from `body` that caused harsh contrast clashes against white cards. Moved `/halisaha-bg.jpg` exclusively inside `.hero-strip` behind a deep emerald-slate gradient scrim (`12:1+` contrast).
  - Replaced `Segoe UI` monochrome hierarchy with paired **Display (`Barlow Condensed`)**, **UI/Body (`Plus Jakarta Sans`)**, and **SQL/Code (`JetBrains Mono`)** fonts plus `tabular-nums`.
  - Replaced arbitrary paddings and inline `style={{ ... }}` hex overrides with strict `4px/8px` spacing tokens and semantic CSS variables.
  - Replaced emoji/text-only controls with crisp, uniform `24x24` `1.75px`-stroke vector SVG icons (`src/components/Icons.jsx`).

---

## 2. WCAG AA Verified Color Palette

All button text, badge labels, and body copy maintain at least **4.5:1** contrast (normal text) and **3:1** UI boundary contrast in both Light and Dark modes.

### Light Mode Tokens (`:root`)
| Token | Hex / Value | Usage & Contrast |
|---|---|---|
| `--bg-canvas` | `#F3F6F5` | Page canvas |
| `--bg-surface` | `#FFFFFF` | Elevated cards, tables, modals |
| `--bg-surface-subtle` | `#F8FAFC` | Nested slot cards, table headers, scout cards |
| `--bg-surface-muted` | `#EEF2F6` | Input subtle tracks, neutral pills |
| `--bg-header` | `rgba(11, 17, 24, 0.92)` | Sticky glassmorphic top bar |
| `--text-primary` | `#0F172A` | Headings, primary data (`17.4:1` on `#FFF`) |
| `--text-secondary` | `#475569` | Subtitles, metadata (`7.2:1` on `#FFF`) |
| `--text-muted` | `#64748B` | Captions, table labels (`4.6:1` on `#FFF`) |
| `--brand-primary` | `#047857` | Primary CTA fill (`5.48:1` with `#FFFFFF` text) |
| `--brand-primary-hover` | `#065F46` | Primary CTA hover |
| `--brand-soft` | `#ECFDF5` | Positive badge / alert fill |
| `--brand-border` | `#A7F3D0` | Positive surface border |
| `--brand-text` | `#065F46` | Text on `--brand-soft` (`7.3:1`) |
| `--accent-blue` | `#1D4ED8` | Secondary CTA fill (`6.7:1` with `#FFFFFF`) |
| `--accent-blue-soft` | `#EFF6FF` | Info badge fill |
| `--accent-blue-text` | `#1E40AF` | Text on `--accent-blue-soft` |
| `--status-amber` | `#B45309` | Waitlist / warning CTA (`5.02:1` with `#FFFFFF`) |
| `--status-amber-soft` | `#FFFBEB` | Prime-time / reliability warning badge |
| `--status-amber-text` | `#92400E` | Text on `--status-amber-soft` |
| `--status-danger` | `#B91C1C` | Destructive CTA (`6.47:1` with `#FFFFFF`) |
| `--status-danger-soft` | `#FEF2F2` | Booked / error surface |
| `--status-danger-text` | `#991B1B` | Text on `--status-danger-soft` |
| `--status-purple-soft` | `#F3E8FF` | Group / tournament status fill |
| `--status-purple-text` | `#6B21A8` | Text on `--status-purple-soft` |
| `--border-subtle` | `#E2E8F0` | Card & table borders |
| `--border-strong` | `#CBD5E1` | Form input borders |
| `--focus-ring` | `#047857` | Keyboard `:focus-visible` outline |

### Dark Mode Tokens (`[data-theme="dark"]`)
| Token | Hex / Value | Usage & Contrast |
|---|---|---|
| `--bg-canvas` | `#0B1015` | Deep athletic slate canvas |
| `--bg-surface` | `#121A22` | Elevated card surfaces |
| `--bg-surface-subtle` | `#17212B` | Nested slot cards, table headers |
| `--bg-surface-muted` | `#1E2A37` | Tracks, neutral pills |
| `--text-primary` | `#F1F5F9` | Primary text (`15.8:1` on `#121A22`) |
| `--text-secondary` | `#94A3B8` | Subtitles, metadata (`6.4:1`) |
| `--text-muted` | `#7C8DA3` | Labels, timestamps (`4.6:1`) |
| `--brand-primary` | `#10B981` | Primary CTA (`#042F1E` ink = `7.9:1`) |
| `--brand-on-primary` | `#042F1E` | High-contrast dark ink on bright emerald |
| `--status-amber` | `#F59E0B` | Amber CTA (`#1C1002` ink = `9.6:1`) |
| `--status-amber-on` | `#1C1002` | High-contrast dark ink on amber |
| `--accent-blue` | `#2563EB` | Secondary CTA (`#FFFFFF` text) |
| `--status-danger` | `#DC2626` | Destructive CTA (`#FFFFFF` text) |
| `--border-subtle` | `#23303E` | Card & table dividers |
| `--border-strong` | `#334457` | Input boundaries |

---

## 3. Typography & Numeric Discipline

- **Display / KPIs / OVR Shields:** `Barlow Condensed`, weights `600, 700, 800`.
- **Body / Controls / Tables:** `Plus Jakarta Sans`, weights `400, 500, 600, 700, 800`.
- **SQL & Operation Codes:** `JetBrains Mono`, weights `400, 500, 600`.
- **Tabular Figures:** `.tabular-nums` (`font-variant-numeric: tabular-nums`) applied to all TL prices, kickoff times, OVR ratings, standings columns (`MP, W, D, L, GF, GA, GD, PTS`), and query duration metrics (`ms`).

---

## 4. 4px / 8px Spacing Rhythm & Radii

- `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`, `--space-10: 40px`, `--space-12: 48px`
- `--radius-sm: 8px` (inputs, buttons, small pills)
- `--radius-md: 12px` (nested cards, slot cards, scout cards)
- `--radius-lg: 16px` (main Bento section cards, stadium pitch container)
- `--radius-pill: 9999px` (status badges, telemetry tags)

---

## 5. Accessibility & Motion Rules

- Native `<button>`, `<select>`, and `<label htmlFor="...">` bindings on every interactive form control.
- Tab navigation uses `role="tablist"`, `role="tab"`, and `aria-selected`.
- Notification banner uses `role="status"` and `aria-live="polite"`.
- Visible `2px solid var(--focus-ring)` with `outline-offset: 2px` on `:focus-visible`.
- `@media (prefers-reduced-motion: reduce)` disables hover/enter transitions and skeletons.
- Minimum interactive control height: `40px` (`32px` for compact table actions).
