/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A board: items as cards in columns by their state; drag a card to another column to move it on (dnd-kit, MIT) - with
// the mouse, a finger, or the keyboard (space to lift, arrows, space to drop) - or use the card's "Move to" menu. A
// column a card may not go to stays dim while it is dragged; the move runs onMove and the card waits there until it is done.
//   <Board columns={[{ id, label, tone }]} items={list} itemKey={(x) => x.id} columnOf={(x) => x.state}
//     card={(x) => <b>{x.name}</b>} canMove={(x, to) => bool} onMove={async (x, to) => ...} label="Offers" />
import { useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";

function Card({ id, item, children, moves, onPick, busy }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, data: item, disabled: busy || !moves.length });
  const style = transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined;
  return (
    <li ref={setNodeRef} style={style} className={`kit-board-card ${isDragging ? "lifted" : ""} ${busy ? "busy" : ""}`} {...attributes} {...listeners}>
      {children}
      {moves.length ? (
        <select className="kit-board-move" aria-label="Move to" value="" disabled={busy} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => e.target.value && onPick(e.target.value)}>
          <option value="">Move to…</option>{moves.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>) : null}
    </li>
  );
}

function Column({ col, count, open, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id, disabled: !open });
  return (
    <section ref={setNodeRef} className={`kit-board-col ${col.tone || ""} ${isOver && open ? "over" : ""} ${open ? "" : "shut"}`} aria-label={col.label}>
      <h3>{col.label} <span className="kit-board-n">{count}</span></h3>
      <ul>{children}</ul>
    </section>
  );
}

export function Board({ columns, items, itemKey, columnOf, card, canMove = () => true, onMove, label = "Board", empty = "Nothing here" }) {
  const [dragging, setDragging] = useState(null), [busy, setBusy] = useState("");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const move = async (item, to) => {
    if (to === columnOf(item) || !canMove(item, to)) return;
    setBusy(itemKey(item));
    try { await onMove(item, to); } finally { setBusy(""); }
  };
  return (
    <DndContext sensors={sensors} onDragStart={(e) => setDragging(e.active.data.current)} onDragCancel={() => setDragging(null)}
      onDragEnd={(e) => { setDragging(null); if (e.over && e.active.data.current) move(e.active.data.current, e.over.id); }}>
      <div className="kit-board" role="group" aria-label={label}>
        {columns.map((col) => {
          const here = items.filter((x) => columnOf(x) === col.id);
          const open = !dragging || columnOf(dragging) === col.id || canMove(dragging, col.id);
          return (
            <Column key={col.id} col={col} count={here.length} open={open}>
              {here.length ? here.map((x) => (
                <Card key={itemKey(x)} id={itemKey(x)} item={x} busy={busy === itemKey(x)} onPick={(to) => move(x, to)}
                  moves={columns.filter((c) => c.id !== col.id && canMove(x, c.id))}>{card(x)}</Card>))
                : <li className="kit-board-empty">{empty}</li>}
            </Column>
          );
        })}
      </div>
    </DndContext>
  );
}
