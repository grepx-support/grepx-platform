/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Bar replay: the chart shows history only up to a chosen bar, then moves on a bar at a time (by hand or playing at a
// speed) - to practise reading a chart, or to paper trade the past. -> {on, idx, playing, speed, start, step, play,
// pause, stop, setSpeed}; onBar(i) is told each bar that appears.
import { useEffect, useRef, useState } from "react";

export const SPEEDS = { "1x": 800, "2x": 400, "5x": 160, "10x": 80 };

export function useReplay(count, onBar) {
  const [r, setR] = useState({ on: false, idx: 0, playing: false, speed: "2x" });
  const told = useRef(onBar);
  told.current = onBar;
  const step = () => setR((s) => {
    if (!s.on || s.idx >= count - 1) return { ...s, playing: false };
    told.current?.(s.idx + 1);
    return { ...s, idx: s.idx + 1 };
  });
  useEffect(() => {
    if (!r.on || !r.playing) return undefined;
    const t = setInterval(step, SPEEDS[r.speed]);
    return () => clearInterval(t);
  }, [r.on, r.playing, r.speed, count]);                                           // eslint-disable-line react-hooks/exhaustive-deps
  return {
    ...r,
    start: (idx) => setR({ on: true, idx: Math.max(1, Math.min(count - 1, idx)), playing: false, speed: r.speed }),
    step, play: () => setR((s) => ({ ...s, playing: true })), pause: () => setR((s) => ({ ...s, playing: false })),
    stop: () => setR((s) => ({ ...s, on: false, playing: false })), setSpeed: (speed) => setR((s) => ({ ...s, speed })),
  };
}
