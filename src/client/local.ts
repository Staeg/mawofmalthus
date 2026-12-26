import type { Link } from './client';
import type { Config } from '../host/host';
import HostWorker from '../host/worker?worker';

/** The match worker, plus a link for the player on this machine. Remote players attach through `route`. */
export class LocalHost {
  worker = new HostWorker(); link: Link; route: ((pid: number, kind: 'snap' | 'ev', data: any) => void) | null = null; onMeta: ((m: any) => void) | null = null;
  constructor(cfg: Config) {
    const l: Link = this.link = { remote: false, send: b => this.worker.postMessage({ k: 'in', p: 0, b }, [b]), cmd: (c, n) => this.worker.postMessage({ k: 'cmd', p: 0, c, n }), close: () => this.worker.terminate() };
    this.worker.onmessage = ({ data: m }) => { if (m.k === 'meta') { l.onMeta?.(structuredClone(m.m)); this.onMeta?.(m.m); } else if (m.p === 0) m.k === 'snap' ? l.onSnap?.(m.b) : l.onEvents?.(m.e); else this.route?.(m.p, m.k, m.k === 'snap' ? m.b : m.e); };
    this.worker.onerror = e => l.onEnd?.('The match stopped unexpectedly: ' + e.message);
    this.worker.postMessage({ k: 'start', cfg });
  }
  input(p: number, b: ArrayBuffer) { this.worker.postMessage({ k: 'in', p, b }); }
  post(k: 'leave' | 'rejoin', p: number) { this.worker.postMessage({ k, p }); }
  pause(v: boolean) { this.worker.postMessage({ k: 'pause', v }); }
}
