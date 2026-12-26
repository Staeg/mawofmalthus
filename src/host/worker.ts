import { Config, Host } from './host';
/** The match runs here so rendering can never stall it. */
let h: Host | null = null, next = 0, timer: ReturnType<typeof setTimeout> | undefined;
const post = (m: any, t?: Transferable[]) => (self as any).postMessage(m, t ?? []);
function loop() { const now = performance.now(); let n = 0; while (now >= next && n < 6) { h?.step(); next += 1000 / 30; n++; } if (now - next > 400) next = now; timer = setTimeout(loop, Math.max(1, next - performance.now())); }
self.onmessage = ({ data: m }: MessageEvent) => {
  if (m.k === 'start') { h = new Host(m.cfg as Config, { snap: (p, b) => post({ k: 'snap', p, b }, [b]), events: (p, e) => post({ k: 'ev', p, e }), meta: m => post({ k: 'meta', m }) }); next = performance.now(); clearTimeout(timer); loop(); }
  else if (!h) return;
  else if (m.k === 'in') h.input(m.p, m.b);
  else if (m.k === 'leave') h.leave(m.p);
  else if (m.k === 'rejoin') h.rejoin(m.p);
  else if (m.k === 'pause') { h.paused = m.v; }
  else if (m.k === 'cmd') h.w.command(m.p, m.c, m.n);
};
