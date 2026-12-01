/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// An indicator's or a script's settings as small fields: numbers, lists, tick boxes, text - from their param specs
// ({key, label | title, def, type, options, min, max, step}).
export function ParamFields({ specs = [], values = {}, onChange }) {
  const set = (k, v) => onChange({ ...values, [k]: v });
  return (
    <span className="sm-chart-set">{specs.map((p) => {
      const v = values[p.key] ?? p.def, label = p.label || p.title;
      const field = p.options ? <select value={v} onChange={(e) => set(p.key, e.target.value)}>{p.options.map((o) => <option key={o}>{o}</option>)}</select>
        : typeof p.def === "number" ? <input type="number" value={v} min={p.min} max={p.max} step={p.step || 1} onChange={(e) => set(p.key, Number(e.target.value))} />
          : typeof p.def === "boolean" ? <input type="checkbox" checked={!!v} onChange={(e) => set(p.key, e.target.checked)} />
            : <input value={v ?? ""} onChange={(e) => set(p.key, e.target.value)} />;
      return <label key={p.key}>{label}{field}</label>;
    })}</span>
  );
}
