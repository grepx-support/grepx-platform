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
| Expense claims | D | 2026-12-08. `grepx_bff/people/expenses.py` `/my/expenses` (build(deciders), PAYROLL feature): claim + receipt -> approval-service `expense_claim` -> payroll ADJUST month=next kind=reimbursement (untaxed, on top of net). web-react `MyExpenses.jsx` + `expenses.js`; Approvals cards show the amount and open the receipt (`download.js openFile`); payslip screen / PDF "Reimbursed (not taxed)". `ask(amount, currency)` |
| Grid: Edit selection | D | 2026-12-08. DataGrid toolbar "Edit selection (rows x cols)": blocks, whole rows, whole columns (Ctrl for more) open in a panel (`grid/EditSelection.jsx`, pure `grid/selection.js`): set a column for all or cell by cell (lists, date / time pickers), checked like typing, put back in one step - one Undo (`EditQueue.editMany`). Read-only rows / columns, formulas and own columns left out and counted. Up to 300 rows one by one, more: whole column only. DataGrid `describe` (row name) and `side` (panel beside the grid) props |
| Company layouts (admin decides widgets) | D | 2026-12-08. `grepx_bff/routers/layouts.py` `/layouts/{place}` (common router; settings-service `layout.<business>.<place>`; GET any member, PUT / DELETE manage_business). Kit `DashboardGrid` props.company: widgets removed for everyone gone, people start from / reset to the company's arrangement; admin "For everyone": save this layout, remove / put back a widget, reset everyone's. Pure helpers in `dashboard/layout.js`. NEXT: HomeBoard (React) the same; side panels |
| Side panel beside a page (admin chooses) | D | 2026-12-08. web-react `side/SidePanel.jsx` + pure `side/panel.js`: widgets {id,title,icon,render}; admin "Choose" (tick, up / down, Save for everyone, Reset) kept in `/layouts/<place>`; anyone folds it away. DataGrid `side` may be `(rows) => ...` (drawn with the rows as edited). Business lib `layouts.js companyLayout(place)` for the kit DashboardGrid |
| Grid look in the Workspace theme | D | 2026-12-08. Selection tint from the theme's blue (`grid/tint.js`), save / refused marks as light tints that work in dark mode, list cells' text stops before the arrow |
| Grid for a busy day (500 rows a day) | D | 2026-12-08. DataGrid: quick chips with live counts (`grid/quick.js`, QuickBar: day strip, needs, time, state - faceted counts), Group by with heading lines that fold (`grid/groups.js`), row tints (`rowTone`), compact rows, saved Views (`grid/views.js`, Views.jsx: mine on the device; for everyone via `/grid-views/<place>` - `routers/grid_views.py`, `grid/sharedViews.js`), page buttons (`actions`, grid.goTo). Row numbers clickable (Shift / Ctrl); one row opens whole as a form (double-click its number, "Edit row" / Ctrl+E on a cell); paste a block from Excel into the edit panel (fills right and down) |
| Grid like Excel: menu, keys, times | D | 2026-12-08. Right-click menu (`grid/ContextMenu.jsx`, pure `grid/clip.js`): Copy, Cut (one undo), Paste, Edit row(s) / selection, Add a row, Duplicate rows, Clear; "+ Row". Keys: Shift+Space then Shift+Up / Down grows whole rows, Ctrl+D / Ctrl+R fill, Ctrl adds blocks, Ctrl+E edit. Time cells suggest the quarter hours as you type (`grid/times.js`, `timeCell.jsx`, `TimeList.jsx`; 930, 9:30 pm, 7 -> 07:00 and 19:00; shown 24 h with "7:00 pm" beside); the edit panel uses the same (TimeInput) |
| Audit trail (who did what, when) | D | 2026-12-08. `grepx_bff/audit_trail.py`: `diff(before, after, fields)` field by field (money, places, lists as words; a new record's zeros left out), `record(k, entity, id, label, action, changes, note, amount)` -> audit-log-service (append only, one row per change, ordered by time + seq; never breaks the change), `build({kind: perms})` GET /audit-trail (each kind only for those allowed; who / words / dates). web-react `pages/AuditTrail.jsx`, `audit/History.jsx` (a record's history on demand), `audit/trail.js`. NEXT: People (letters, salary, approvals) and Kitchen record into it; export to Excel |
| Workspace: calm dashboards | D | 2026-12-08. Kit widget heads without gradients, icons as tinted circles in the one blue, home tiles flat (`workspace.css`) |
| Customisable home (HomeBoard) | D | `web-react/src/home/HomeBoard.jsx` + `arrange.js`: product lists widgets {id,title,icon,size,href,render}; viewer Customise: drag / arrows, width S-M-Wide, hide, add back, reset; saved per viewer (kit DashboardLayout + store). Used by People HR home. NEXT: FleetWise, Kitchen homes adopt it; save layout on the server per user |

## Setup and operations
| Feature | State | Notes |
|---|---|---|
| First admin from the browser | D | 2026-12-06. `grepx_bff/first_admin.py` `/setup/first-admin` (common router): log-in page offers "Set up the admin" only while no one has the admin role; needs the setup code (HMAC of the server's secret key: `scripts/run.sh admin-code`, printed by deploy.sh when no ADMIN_* given); phone / name / password checked first with what a phone looks like; same saga as `scripts/run.sh admin` (which now names a bad phone before anything is made). Web `modules/core/first-admin.js`. Products' deploy.sh: print the code (People done; Studio, FleetWise, Kitchen to copy the 3 lines) |
