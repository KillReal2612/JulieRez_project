import { section } from './context';
import { enabled, goals, track } from './core';
import { journey } from './journey';

// Сумма уникальных интервалов. Повторный просмотр тех же секунд не увеличивает охват.
export class Coverage {
  percent = 0;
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
    const watched = this.ranges.reduce((sum, [a,b]) => sum + b - a, 0);
    this.percent = Math.min(100, Math.floor(100 * watched / duration));
    return watched >= duration * 0.75;
  }
}

// Протокол iframe VK.VideoPlayer (vk.com/js/api/videoplayer.js).
// Слушаем только окно конкретного плеера с подтверждённым origin VK.
export function watchVK(frame: HTMLIFrameElement) {
  const url = new URL(frame.src);
  const provider_id = url.searchParams.get('oid') + '_' + url.searchParams.get('id');
  if (!/^-?\d+_\d+$/.test(provider_id)) return () => {};
  const meta = frame.closest<HTMLElement>('[data-vk]')?.dataset;
  if (!meta?.portfolioId || !meta.projectId || !meta.category) return () => {};
  const { portfolioId: portfolio_id, projectId: project_id, category: portfolio_type } = meta;
  const video_id = portfolio_id.replace(/^video_/, '');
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
    const engaged = coverage.sample(data.time, duration, performance.now());
    const block = section(frame);
    const params = {
      ...block, portfolio_id, portfolio_category: portfolio_type, content_type: 'video', project_id,
      video_id, portfolio_type, video_platform: 'vk', video_location: block.section_id,
      video_category: frame.closest('.rsec')?.id || portfolio_type,
      ...(duration ? { video_duration: duration, progress_percent: coverage.percent } : {}),
    };
    track(goals.play, params, video_id);
    if (engaged) track(goals.engaged, params, video_id);
    if (enabled()) journey.video(video_id, meta?.title?.replace(/ — видео$/, ''), coverage.percent);
  }
  window.addEventListener('message', message);
  document.addEventListener('jr:consent', reset);
  frame.addEventListener('load', () => frame.contentWindow?.postMessage({ method: 'init' }, url.origin));
  return () => {
    window.removeEventListener('message', message);
    document.removeEventListener('jr:consent', reset);
  };
}
