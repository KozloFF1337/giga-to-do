import { useEffect, useRef, useState } from 'react';
import { getStaffCharacters, loadPixelAssets } from './pixel-engine.ts';
import { spriteIndex } from './staff-sprites.js';

// Head-and-shoulders crop of a staff member's own sprite (front-facing idle frame).
export function StaffAvatar({ gender, look, size = 32, title }) {
  const canvas = useRef(null), [ready, setReady] = useState(getStaffCharacters().length > 0);
  useEffect(() => { if (!ready) loadPixelAssets().then(() => setReady(true)).catch(() => {}); }, [ready]);
  useEffect(() => {
    const character = getStaffCharacters()[spriteIndex(gender, look)];
    const ctx = canvas.current?.getContext('2d'); if (!ctx || !character) return;
    const frame = character.down[1] ?? character.down[0];
    ctx.clearRect(0, 0, 16, 22);
    frame.slice(2, 24).forEach((row, y) => row.forEach((color, x) => { if (color) { ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); } }));
  }, [ready, gender, look]);
  return <canvas ref={canvas} className="staff-avatar" width="16" height="22" style={{ width: size, height: size * 22 / 16 }} role="img" aria-label={title} title={title} />;
}
