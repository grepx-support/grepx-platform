/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Replay's controls: start from a date, step, play / pause at a speed, back to now.
import { SPEEDS } from "./useReplay.js";

const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);

export function ReplayBar({ replay, bars }) {
  if (!replay.on) {
    const from = (e) => { const t = Date.parse(`${e.target.value}T00:00:00Z`) / 1000; replay.start(bars.findIndex((b) => b.time >= t)); };
    return <span className="sm-replay"><label>Replay from<input type="date" min={bars[1] ? day(bars[1].time) : undefined} max={bars.length ? day(bars.at(-1).time) : undefined} onChange={from} /></label></span>;
  }
  return (
    <span className="sm-replay" role="group" aria-label="Replay">
      <b>{day(bars[replay.idx].time)}</b>
      {replay.playing ? <button type="button" className="btn small" onClick={replay.pause}>⏸ Pause</button> : <button type="button" className="btn small" onClick={replay.play}>▶ Play</button>}
      <button type="button" className="btn small" onClick={replay.step}>Next bar ⏭</button>
      <select aria-label="Speed" value={replay.speed} onChange={(e) => replay.setSpeed(e.target.value)}>{Object.keys(SPEEDS).map((s) => <option key={s}>{s}</option>)}</select>
      <button type="button" className="btn small" onClick={replay.stop}>Back to now</button>
    </span>
  );
}
