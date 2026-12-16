import { enabled, goals, page, track } from './core';

// Сумма уникальных интервалов. Повторный просмотр тех же секунд не увеличивает охват.
export class Coverage {
  private ranges: [number, number][] = [];
  private previous?: { time: number; at: number };
  resetPosition() { this.previous = undefined; }
  sample(time: number, duration: number, at: number) {
    if (!Number.isFinite(duration) || !Number.isFinite(time) || duration <= 0 || time < 0 || time > duration) return false;
    const prev = this.previous;
    this.previous = { time, at };
    if (!prev || time <= prev.time) return false;
    const elapsed = (at - prev.at) / 1000;
    // Допускаем ускорение до 2x и небольшую погрешность доставки postMessage.
    if (elapsed > 4 || time - prev.time > elapsed * 2 + 0.25) return false;
    let start = prev.time, end = time;
    this.ranges = this.ranges.filter(([a, b]) => {
      if (b < start || a > end) return true;
      start = Math.min(start, a);
      end = Math.max(end, b);
      return false;
    });
    this.ranges.push([start, end]);
    return this.ranges.reduce((sum, [a,b]) => sum + b - a, 0) >= duration * 0.75;
  }
}

// Протокол iframe VK.VideoPlayer (vk.com/js/api/videoplayer.js).
// Слушаем только окно конкретного плеера с подтверждённым origin VK.
export function watchVK(frame: HTMLIFrameElement) {
  const url = new URL(frame.src);
  const video_id = url.searchParams.get('oid') + '_' + url.searchParams.get('id');
  if (!/^-?\d+_\d+$/.test(video_id)) return () => {};
  const portfolio_type = page().page_id === 'about' ? 'award' : page().page_type === 'case' ? 'case' : 'reels';
  const params = { video_id, portfolio_type };
  let coverage = new Coverage();
  let duration = 0;
  let playing = false;
  let ad = false;
  const reset = () => { if (!enabled()) { coverage = new Coverage(); playing = false; } };
  function message(e: MessageEvent) {
    if (e.source !== frame.contentWindow || !/^https:\/\/([\w-]+\.)?vk(video)?\.(ru|com)$/.test(e.origin)) return;
    const data = e.data;
    if (!enabled() || !data || typeof data !== 'object') return;
    if (data.event === 'adStarted' || data.event === 'adCompleted') {
      ad = data.event === 'adStarted';
      coverage.resetPosition();
      return;
    }
    if (ad) return;
    if (Number.isFinite(data.duration) && data.duration > 0) duration = data.duration;
    switch (data.event) {
      case 'paused': case 'ended': case 'error':
        playing = false;
        coverage.resetPosition();
        return;
      case 'seeked':
        coverage.resetPosition();
        return;
      case 'started': case 'resumed':
        playing = true;
        coverage.resetPosition();
        break;
      case 'timeupdate':
        if (data.state === 'playing') playing = true;
        if (!playing || (data.state && data.state !== 'playing')) return;
        break;
      default: return;
    }
    track(goals.play, params, video_id);
    if (coverage.sample(data.time, duration, performance.now())) track(goals.engaged, params, video_id);
  }
  window.addEventListener('message', message);
  document.addEventListener('jr:consent', reset);
  frame.addEventListener('load', () => frame.contentWindow?.postMessage({ method: 'init' }, url.origin));
  return () => {
    window.removeEventListener('message', message);
    document.removeEventListener('jr:consent', reset);
  };
}
