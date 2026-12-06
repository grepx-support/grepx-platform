# grepx-platform roadmap

Shared shell, BFF and web kit for every GrepX product. D = done, N = next.

## Look and feel
| Feature | State | Notes |
|---|---|---|
| Design tokens, light/dark, palettes | D | `web/kit/css/tokens.css`, `palettes.css`; contrast-tested (`kit/test/contrast.test.mjs`) |
| **Workspace theme (enterprise default)** | D | 2026-12-06. Google-Workspace-style: white/grey, one blue (#1a73e8), hairlines, flat elevation, pill nav, underline tabs, no gradients/glows/tilt. `css/workspace.css` + palette block. Default for every product; always offered; product.json `"palette": "brand"` opts out |
| Workspace for React pages (web-react) | N | audit web-react components for inline colours/gradients |
| Workspace on landing pages | D | `workspace.css` calms every product's public page (lp-*, sp-*): one colour, no rainbow icons, glow, tilt |
| Font: self-host Inter / Roboto (Apache/OFL) | N | drop Google Fonts call for offline/enterprise networks |

## Shared modules
| Feature | State | Notes |
|---|---|---|
| Approval requests router + page | D | `grepx_bff/people/approvals.py` at `/approval-requests`; `web-react/src/pages/Approvals.jsx` |
| After-approval hooks | D | `@on_approved(kind)` observer: products keep other services in step after a yes; best effort |
| Notices (team messages) | D | `grepx_bff/people/notices.py` `/notices` (Team feature) + `web-react/src/pages/Notices.jsx`; notification-service broadcast template, history from the delivery log |
| Helpdesk | D | `grepx_bff/people/helpdesk.py` + `tickets.py` (pure); web-react `Helpdesk.jsx`, `MyHelp.jsx`, `Ticket.jsx`; task-service COMMENT + status note |
| Attendance month + corrections | D | `grepx_bff/people/attendance.py` + `month.py` (pure); web-react `Attendance.jsx`, `MyAttendance.jsx`, `FixDay.jsx`; roster-service CORRECT (held by approval-service for staff) |
| Team leads approve their reports' leave | D | `people/reports.py` (strategy: product says who reports to whom), `leave.py` `/leave/reports`; web-react `TeamLeave.jsx` |
| Customisable home (HomeBoard) | D | `web-react/src/home/HomeBoard.jsx` + `arrange.js`: product lists widgets {id,title,icon,size,href,render}; viewer Customise: drag / arrows, width S-M-Wide, hide, add back, reset; saved per viewer (kit DashboardLayout + store). Used by People HR home. NEXT: FleetWise, Kitchen homes adopt it; save layout on the server per user |

## Setup and operations
| Feature | State | Notes |
|---|---|---|
| First admin from the browser | D | 2026-12-06. `grepx_bff/first_admin.py` `/setup/first-admin` (common router): log-in page offers "Set up the admin" only while no one has the admin role; needs the setup code (HMAC of the server's secret key: `scripts/run.sh admin-code`, printed by deploy.sh when no ADMIN_* given); phone / name / password checked first with what a phone looks like; same saga as `scripts/run.sh admin` (which now names a bad phone before anything is made). Web `modules/core/first-admin.js`. Products' deploy.sh: print the code (People done; Studio, FleetWise, Kitchen to copy the 3 lines) |
