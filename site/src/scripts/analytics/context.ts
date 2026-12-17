import { page } from './core';

// Только публичные блоки. Порядок вычисляем по DOM, включая раскрываемые элементы.
export const blocks = new Map<Element, string>();
for (const el of document.querySelectorAll<HTMLElement>('[data-section-id]')) {
  blocks.set(el, el.dataset.sectionId!);
}

export function section(el: Element | null) {
  while (el && !blocks.has(el)) el = el.parentElement;
  return el ? { section_id: blocks.get(el)!, section_position: [...blocks.keys()].indexOf(el) + 1 }
    : { section_id: 'content' };
}

export function position(el: Element, selector: string) {
  return [...document.querySelectorAll(selector)].indexOf(el) + 1;
}

function conversion(form: Element, trigger?: HTMLElement) {
  const { page_id: origin_page_id, page_path: origin_page_path } = page();
  const form_id = form.getAttribute('data-form-id')!;
  const modal = !!form.closest('dialog');
  const service_id = trigger?.closest<HTMLElement>('[data-fmt-panel]')?.dataset.fmtPanel;
  const cta_source = trigger?.dataset.ctaSource ?? (modal ? 'modal_direct' : 'inline_form');
  const block = trigger?.closest('main') || !modal ? section(trigger ?? form) : { section_id: cta_source };
  const suffix = trigger?.dataset.ctaId ?? (form_id === 'contact_inline' ? 'inline_form' : form_id);
  return {
    ...block, origin_page_id, origin_page_path, form_id, form_type: modal ? 'modal' : 'inline',
    cta_source, cta_id: origin_page_id + '_' + suffix,
    ...(service_id ? { service_id } : {}),
    ...(trigger?.dataset.ctaText ? { cta_text: trigger.dataset.ctaText } : {}),
  };
}

export type Conversion = ReturnType<typeof conversion>;
const contexts = new WeakMap<Element, Conversion>();
export function beginModal(form: Element, trigger?: HTMLElement) {
  const context = conversion(form, trigger);
  contexts.set(form, context);
  return context;
}
export function clearModal(dialog: Element) {
  dialog.querySelectorAll('[data-contact-form]').forEach(form => contexts.delete(form));
}
export function formContext(form: Element) {
  return contexts.get(form) ?? conversion(form);
}
