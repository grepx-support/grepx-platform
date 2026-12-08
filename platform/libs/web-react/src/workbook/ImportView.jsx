/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// One import, sheet by sheet: new rows, changed cells (old -> new), rows to delete, clashes (changed in the app since the
// export - skipped) and errors (not taken); after applying, what was done, refused or skipped.
import { Pill } from "../kit.jsx";

const STATE = { waiting: ["Waiting for approval", "warn"], applied: ["Applied", "good"], rejected: ["Turned down", "bad"],
  withdrawn: ["Taken back", ""], nothing: ["No changes", ""] };

export const stateOf = (s) => STATE[s] || [s, ""];

function Section({ title, items, render, tone = "" }) {
  if (!items?.length) return null;
  return (
    <details className={`wb-part ${tone}`} open={items.length <= 20}>
      <summary><b>{title}</b> · {items.length}</summary>
      <ul>{items.slice(0, 300).map((x, i) => <li key={i}>{render(x)}</li>)}</ul>
      {items.length > 300 ? <p className="muted small">and {items.length - 300} more</p> : null}
    </details>);
}

const row = (x) => <span className="muted">row {x.row}</span>;

export function ImportView({ rec }) {
  const [label, tone] = stateOf(rec.state);
  const res = rec.result;
  return (
    <div className="wb-import">
      <p><Pill tone={tone}>{label}</Pill> <span className="muted">{rec.file} · by {rec.by_name}{rec.approved_by ? ` · approved by ${rec.approved_by}` : ""}</span></p>
      {res ? (
        <>
          <Section title="Done" items={res.done} render={(x) => <>{x.sheet}: {x.label} - {x.what} {row(x)}</>} tone="good" />
          <Section title="Refused by the app" items={res.failed} render={(x) => <>{x.sheet}: {x.label} - {x.why} {row(x)}</>} tone="bad" />
          <Section title="Skipped" items={res.skipped} render={(x) => <>{x.sheet}: {x.label} - {x.why} {row(x)}</>} tone="warn" />
        </>) : null}
      {(rec.diffs || []).map((d) => (
        <section key={d.sheet} className="wb-sheet">
          <h3>{d.sheet}</h3>
          {!d.added.length && !d.changed.length && !d.deleted.length && !d.errors.length ? <p className="muted">No changes.</p> : null}
          <Section title="New" items={d.added} render={(x) => <><b>{x.label}</b> {row(x)}</>} tone="good" />
          <Section title="Changed" items={d.changed} render={(x) => (
            <><b>{x.label}</b> {x.clash ? <Pill tone="warn">changed in the app since - will be skipped</Pill> : null} {row(x)}
              <ul className="wb-changes">{x.changes.map((c, i) => <li key={i}>{c.heading}: <s>{c.from}</s> → <b>{c.to}</b></li>)}</ul></>)} />
          <Section title="To delete" items={d.deleted} render={(x) => <><b>{x.label}</b> {row(x)}</>} tone="bad" />
          <Section title="Not taken" items={d.errors} render={(x) => <>{x.text} {row(x)}</>} tone="bad" />
          {d.ignored?.length ? <p className="muted small">Columns not in this sheet, left alone: {d.ignored.join(", ")}</p> : null}
        </section>))}
    </div>);
}
