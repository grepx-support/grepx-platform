/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A panel beside a page's main work (a sheet, a board): small widgets the product offers - today's numbers, what needs
// doing, quick actions. The company's admin chooses which show and in what order, for everyone ("Choose": tick,
// move up / down, Save; Reset = the product's default) - kept per business (/layouts/<place>). Each person can fold the
// panel away (kept on their device).
//   <SidePanel place="jobs-sheet-side" title="This month" widgets={[{ id, title, icon, render: () => <... /> }]} />
import { useEffect, useState } from "react";
import { Icon } from "../kit.jsx";
import { api, run, store } from "../shell.js";
import { layoutOf, movePick, picksOf, shownWidgets } from "./panel.js";

function Choose({ widgets, company, onSaved, onClose }) {
  const [picks, setPicks] = useState(() => picksOf(widgets, company));
  const save = async (body) => {
    const out = await run(() => (body ? api(`/layouts/${onSaved.place}`, { method: "PUT", body }) : api(`/layouts/${onSaved.place}`, { method: "DELETE" })), "Saved for everyone");
    if (out) { onSaved(out.layout); onClose(); }
  };
  return (
    <div className="k-side-choose" role="group" aria-label="Choose what everyone sees">
      <p className="muted small">What everyone sees here, in this order.</p>
      <ul>{picks.map((p, i) => (
        <li key={p.id}>
          <label><input type="checkbox" checked={p.on} onChange={() => setPicks((x) => x.map((y) => (y.id === p.id ? { ...y, on: !y.on } : y)))} /> {p.title}</label>
          <span>
            <button type="button" className="kit-iconbtn small" aria-label={`Move ${p.title} up`} disabled={i === 0} onClick={() => setPicks((x) => movePick(x, i, -1))}>↑</button>
            <button type="button" className="kit-iconbtn small" aria-label={`Move ${p.title} down`} disabled={i === picks.length - 1} onClick={() => setPicks((x) => movePick(x, i, 1))}>↓</button>
          </span>
        </li>))}</ul>
      <div className="row">
        <button type="button" className="btn small ghost" onClick={() => save(null)} title="Back to the product's default for everyone">Reset</button>
        <span className="gx-grow" />
        <button type="button" className="btn small" onClick={onClose}>Cancel</button>
        <button type="button" className="btn small primary" onClick={() => save(layoutOf(picks))}>Save for everyone</button>
      </div>
    </div>);
}

export function SidePanel({ place, title = "", widgets }) {
  const key = `side_folded_${place}`;
  const [company, setCompany] = useState(undefined), [canSet, setCanSet] = useState(false);
  const [folded, setFolded] = useState(() => !!store?.get?.(key, false)), [choosing, setChoosing] = useState(false);
  useEffect(() => {
    let gone = false;
    api(`/layouts/${place}`).then((r) => { if (!gone) { setCompany(r.layout || null); setCanSet(!!r.can_set); } }, () => { if (!gone) setCompany(null); });
    return () => { gone = true; };
  }, [place]);
  const fold = () => { setFolded(!folded); store?.set?.(key, !folded); };
  const saved = Object.assign((layout) => setCompany(layout), { place });
  if (folded) {
    return <aside className="k-side folded"><button type="button" className="kit-iconbtn" aria-label={`Show ${title || "the side panel"}`} title="Show the panel" onClick={fold}>‹</button></aside>;
  }
  const shown = company === undefined ? [] : shownWidgets(widgets, company);
  return (
    <aside className="k-side" aria-label={title || "Side panel"}>
      <header className="k-side-head">
        <b>{title}</b>
        <span className="gx-grow" />
        {canSet && !choosing ? <button type="button" className="btn small ghost" onClick={() => setChoosing(true)} title="Choose what everyone sees here">Choose</button> : null}
        <button type="button" className="kit-iconbtn small" aria-label="Fold the panel away" title="Fold away" onClick={fold}>›</button>
      </header>
      {choosing ? <Choose widgets={widgets} company={company} onSaved={saved} onClose={() => setChoosing(false)} /> : null}
      {shown.map((w) => (
        <section key={w.id} className="k-side-w" aria-label={w.title}>
          <h3><Icon name={w.icon || "dot"} size={15} /> {w.title}</h3>
          <div>{w.render()}</div>
        </section>))}
      {company !== undefined && !shown.length && !choosing ? <p className="muted small">Nothing chosen to show here.</p> : null}
    </aside>);
}
