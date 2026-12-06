/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A customisable home for every product: the product lists its widgets (only those this viewer may see); each viewer
// arranges their own - "Customise" lets them drag tiles (or use the arrows), change a tile's width, hide it, add a
// hidden one back, or reset to the product's default. Saved per viewer in their browser (the kit's DashboardLayout).
//   <HomeBoard storeKey="hr" widgets={[{ id, title, icon, size: "s"|"m"|"l", href, render: () => <... /> }]} />
import { useMemo, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { DashboardLayout, SIZES } from "/assets/kit/index.js";
import { Icon } from "../kit.jsx";
import { store } from "../shell.js";
import { SIZE_LABEL, before, step } from "./arrange.js";

const keyOf = (k) => `home_layout_${k}`;

function Tile({ w, size, editing, act }) {
  const drag = useDraggable({ id: w.id, disabled: !editing }), drop = useDroppable({ id: w.id, disabled: !editing });
  const ref = (el) => { drag.setNodeRef(el); drop.setNodeRef(el); };
  const style = drag.transform ? { transform: `translate(${drag.transform.x}px, ${drag.transform.y}px)`, zIndex: 3 } : undefined;
  return (
    <section ref={ref} style={style} className={`k-tile size-${size} ${editing ? "editing" : ""} ${drop.isOver ? "over" : ""} ${drag.isDragging ? "lifted" : ""}`} aria-label={w.title}>
      <header>
        {editing ? <span className="k-tile-grip" {...drag.listeners} {...drag.attributes} aria-label={`Move ${w.title}`}><Icon name="grip" size={15} /></span> : null}
        <Icon name={w.icon || "dot"} size={16} />
        {w.href && !editing ? <a href={w.href}><h2>{w.title}</h2></a> : <h2>{w.title}</h2>}
        {editing ? (
          <span className="k-tile-tools">
            <button type="button" className="kit-iconbtn small" aria-label={`Move ${w.title} earlier`} onClick={() => act.step(w.id, -1)}>‹</button>
            <button type="button" className="kit-iconbtn small" aria-label={`Move ${w.title} later`} onClick={() => act.step(w.id, 1)}>›</button>
            <button type="button" className="btn small" aria-label={`Width of ${w.title}: ${SIZE_LABEL[size]}`} onClick={() => act.grow(w.id)}>{SIZE_LABEL[size]}</button>
            <button type="button" className="kit-iconbtn small" aria-label={`Hide ${w.title}`} onClick={() => act.hide(w.id)}><Icon name="x" size={14} /></button>
          </span>) : null}
      </header>
      <div className="k-tile-body">{w.render()}</div>
    </section>
  );
}

export function HomeBoard({ storeKey, widgets }) {
  const byId = useMemo(() => Object.fromEntries(widgets.map((w) => [w.id, w])), [widgets]);
  const [saved, setSaved] = useState(() => store?.get?.(keyOf(storeKey), null) || null);
  const [editing, setEditing] = useState(false);
  const layout = new DashboardLayout(widgets, saved);
  const keep = (next) => { const data = next.toJSON(); setSaved(data); store?.set?.(keyOf(storeKey), data); };
  const change = (fn) => { const l = new DashboardLayout(widgets, saved); fn(l); keep(l); };
  const act = { step: (id, by) => change((l) => l.arrange(step(l.visible(), id, by))), grow: (id) => change((l) => l.grow(id)),
    hide: (id) => change((l) => l.hide(id)), show: (id) => change((l) => l.show(id)) };
  const reset = () => { setSaved(null); store?.set?.(keyOf(storeKey), null); };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const hidden = layout.hiddenIds();
  return (
    <div className="k-home">
      <div className="k-home-bar">
        {editing ? (
          <>
            {hidden.length ? <span className="kit-chips"><small className="muted">Add:</small>{hidden.map((id) => (
              <button type="button" key={id} className="kit-chip" onClick={() => act.show(id)}>+ {byId[id].title}</button>))}</span> : <small className="muted">Drag tiles to move them; every tile is on the page.</small>}
            <button type="button" className="btn small ghost" onClick={reset}>Reset</button>
            <button type="button" className="btn small primary" onClick={() => setEditing(false)}>Done</button>
          </>) : <button type="button" className="btn small ghost" onClick={() => setEditing(true)}><Icon name="layout" size={15} /> Customise</button>}
      </div>
      <DndContext sensors={sensors} onDragEnd={(e) => e.over && change((l) => l.arrange(before(l.visible(), e.active.id, e.over.id)))}>
        <div className="k-home-grid">{layout.visible().map((id) => <Tile key={id} w={byId[id]} size={layout.size(id)} editing={editing} act={act} />)}</div>
      </DndContext>
    </div>
  );
}
