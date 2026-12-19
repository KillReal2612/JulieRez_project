import { NgTemplateOutlet } from '@angular/common';
import { AfterViewInit, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ShortLink } from '../../core/models';
import {
  BG_COLORS, DOT_COLORS, DotShape, EYE_COLORS, EyeShape, QR_PRESETS, QrStyle, loadQrPhoto, normalizeStyle, qrSvg, qrWarnings, sameStyle,
  scanCheck, svgDataUrl, svgToPng,
} from '../../core/qr';
import { parseContent } from '../../core/site';

const STYLE_KEY = 'jr-admin-qr-style';
/** Свои стили Юли — в этом браузере (localStorage), как и последний стиль. */
const PRESETS_KEY = 'jr-admin-qr-presets';
const PRESET_NAME_MAX = 24;
const PNG_WIDTH = 1200;

/**
 * Окно «QR-код» (макет B в Figma): превью, готовые стили, цвета, форма, фото, обводка, видоискатель, подпись;
 * PNG — для роликов и сторис, SVG — для печати. Последний стиль запоминается.
 */
@Component({
  selector: 'app-qr-dialog',
  imports: [NgTemplateOutlet],
  templateUrl: './qr-dialog.html',
})
export class QrDialog implements AfterViewInit {
  private readonly sanitizer = inject(DomSanitizer);
  readonly link = input.required<ShortLink>();
  readonly closed = output<void>();
  /** «Сделать ссылку для QR»: копия этой ссылки с отметкой _qr. */
  readonly makeQrLink = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected readonly presets = QR_PRESETS;
  protected readonly userPresets = signal<QrPreset[]>(readPresets());
  /** Поле названия нового стиля открыто. */
  protected readonly naming = signal(false);
  protected readonly presetName = signal('');
  protected readonly nameMax = PRESET_NAME_MAX;
  protected readonly dotColors = DOT_COLORS;
  protected readonly eyeColors = EYE_COLORS;
  protected readonly bgColors = BG_COLORS;
  protected readonly dotShapes: { label: string; value: DotShape }[] = [
    { label: 'Квадраты', value: 'square' }, { label: 'Точки', value: 'dot' }, { label: 'Скруглённые', value: 'rounded' },
  ];
  protected readonly eyeShapes: { label: string; value: EyeShape }[] = [
    { label: 'Квадрат', value: 'square' }, { label: 'Скруглённый', value: 'rounded' }, { label: 'Круг', value: 'circle' },
  ];

  protected readonly style = signal<QrStyle>(normalizeStyle(readStored()));
  private readonly photo = signal<string | null>(null);
  protected readonly photoMissing = signal(false);

  protected readonly svg = computed(() => qrSvg(this.link().short_url, this.style(), this.photo()));
  protected readonly preview = computed(() => this.sanitizer.bypassSecurityTrustUrl(svgDataUrl(this.svg())));
  /** Текущий стиль не совпадает ни с одним готовым и своим — его можно сохранить. */
  protected readonly canSave = computed(() =>
    ![...QR_PRESETS, ...this.userPresets()].some((p) => sameStyle(p.style, this.style())));
  protected readonly warnings = computed(() => qrWarnings(this.style()));
  /** Обычная ссылка (без _qr): сканы смешаются с кликами. */
  protected readonly plainLink = computed(() => {
    const content = this.link().utm_content ?? '';
    return !(parseContent(content)?.qr || content === 'qr');
  });
  /** true — камера браузера считала код, false — нет, null — проверить нечем (Safari) или ещё проверяем. */
  protected readonly scan = signal<boolean | null>(null);
  protected readonly copied = signal(false);
  protected readonly busy = signal(false);
  private scanRun = 0;

  constructor() {
    loadQrPhoto().then((p) => (p ? this.photo.set(p) : this.photoMissing.set(true)));
    effect(() => localStorage.setItem(STYLE_KEY, JSON.stringify(this.style())));
    effect(() => localStorage.setItem(PRESETS_KEY, JSON.stringify(this.userPresets())));
    effect(() => {
      const svg = this.svg(), url = this.link().short_url, run = ++this.scanRun;
      this.scan.set(null);
      setTimeout(async () => {
        if (run !== this.scanRun) return;
        const ok = await scanCheck(await svgToPng(svg, 600), url).catch(() => null);
        if (run === this.scanRun) this.scan.set(ok);
      }, 250);
    });
  }

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  protected set<K extends keyof QrStyle>(key: K, value: QrStyle[K]): void {
    this.style.update((s) => ({ ...s, [key]: value }));
  }

  protected toggle(key: 'gradient' | 'photo' | 'frame' | 'viewfinder' | 'caption'): void {
    this.set(key, !this.style()[key]);
  }

  protected pickColor(key: 'dots' | 'eyes' | 'bg', event: Event): void {
    const v = (event.target as HTMLInputElement).value;
    if (/^#[0-9a-f]{6}$/i.test(v)) this.set(key, v.toLowerCase());
  }

  protected isPreset(style: QrStyle): boolean {
    return sameStyle(style, this.style());
  }

  protected applyPreset(style: QrStyle): void {
    this.style.set({ ...style });
  }

  protected startNaming(): void {
    this.presetName.set('');
    this.naming.set(true);
    setTimeout(() => this.nameInput()?.nativeElement.focus());
  }

  /** Сохранить текущий стиль под названием; такое же название — перезаписать. */
  protected savePreset(): void {
    const label = this.presetName().trim().slice(0, PRESET_NAME_MAX);
    if (!label) return;
    const style = { ...this.style() };
    this.userPresets.update((list) => {
      const i = list.findIndex((p) => p.label.toLowerCase() === label.toLowerCase());
      return i < 0 ? [...list, { label, style }] : list.map((p, j) => (j === i ? { label, style } : p));
    });
    this.naming.set(false);
  }

  protected deletePreset(label: string): void {
    this.userPresets.update((list) => list.filter((p) => p.label !== label));
  }

  /** Enter — сохранить, Esc — отменить ввод (а не закрыть окно). */
  protected nameKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.savePreset();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.naming.set(false);
    }
  }

  protected color(key: 'dots' | 'eyes' | 'bg'): string {
    return this.style()[key];
  }

  protected custom(key: 'dots' | 'eyes' | 'bg', palette: string[]): boolean {
    return !palette.includes(this.style()[key]);
  }

  private fileName(ext: string): string {
    return `qr-${this.link().slug}.${ext}`;
  }

  private save(blob: Blob, name: string): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  protected async downloadPng(): Promise<void> {
    this.busy.set(true);
    try {
      this.save(await svgToPng(this.svg(), PNG_WIDTH), this.fileName('png'));
    } finally {
      this.busy.set(false);
    }
  }

  protected downloadSvg(): void {
    this.save(new Blob([this.svg()], { type: 'image/svg+xml' }), this.fileName('svg'));
  }

  /** Картинкой в буфер — вставить в сторис, документ, переписку. */
  protected async copyPng(): Promise<void> {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(this.svg(), PNG_WIDTH) })]);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch {
      this.copied.set(false);
    }
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /** Клик по затемнению вокруг окна закрывает его. */
  protected backdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }
}

interface QrPreset {
  label: string;
  style: QrStyle;
}

function readPresets(): QrPreset[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PRESETS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p): p is { label: string; style: unknown } => !!p && typeof p.label === 'string' && p.label.trim() !== '')
      .map((p) => ({ label: p.label.trim().slice(0, PRESET_NAME_MAX), style: normalizeStyle(p.style) }));
  } catch {
    return [];
  }
}

function readStored(): unknown {
  try {
    return JSON.parse(localStorage.getItem(STYLE_KEY) ?? 'null');
  } catch {
    return null;
  }
}
