// Адрес открытой модалки в ?<param>=<значение> (UI_SPEC §3.3): работают «назад» и шаринг.
// Canonical страницы остаётся без параметров (BaseLayout). Открытие — pushState, переключение между
// соседними модалками — replaceState, закрытие — возврат назад по истории (или чистка адреса).

type Options = {
  /** Имя параметра: 'story' | 'post' */
  param: string;
  /** Все модалки раздела */
  dialogs: HTMLDialogElement[];
  /** Значение параметра для модалки */
  valueOf: (dlg: HTMLDialogElement) => string;
};

export function bindModalUrl({ param, dialogs, valueOf }: Options) {
  const byValue = new Map(dialogs.map((d) => [valueOf(d), d]));
  let swapping = false;
  let ignoreClose = 0;

  const current = () => new URL(location.href).searchParams.get(param);
  const withParam = (value: string | null) => {
    const url = new URL(location.href);
    if (value) url.searchParams.set(param, value);
    else url.searchParams.delete(param);
    return url.pathname + url.search + url.hash;
  };

  dialogs.forEach((dlg) => {
    dlg.addEventListener('modal:open', () => {
      const value = valueOf(dlg);
      if (current() === value) return;
      if (swapping) history.replaceState(history.state, '', withParam(value));
      else history.pushState({ jrModal: param }, '', withParam(value));
    });
    dlg.addEventListener('modal:close', () => {
      if (ignoreClose > 0) {
        ignoreClose--;
        return;
      }
      if (current() === null) return;
      if (history.state?.jrModal === param) history.back();
      else history.replaceState(history.state, '', withParam(null));
    });
  });

  window.addEventListener('popstate', () => {
    const api = window.jrModal;
    if (!api) return;
    const value = current();
    const open = dialogs.find((d) => d.open);
    const target = value ? byValue.get(value) : undefined;
    if (target) {
      if (!open) api.open(target.id);
      else if (open !== target) api.swap(open.id, target.id);
    } else if (open) {
      ignoreClose++;
      api.close(open.id);
    }
  });

  return {
    /** Переключение на соседнюю модалку: адрес меняется через replaceState */
    swap(fromId: string, toId: string) {
      swapping = true;
      window.jrModal?.swap(fromId, toId);
      // open() у целевой модалки срабатывает через ~200 ms; флаг держим чуть дольше
      window.setTimeout(() => (swapping = false), 400);
    },
    /** Открыть модалку из адреса при загрузке страницы */
    openFromUrl() {
      const value = current();
      const target = value ? byValue.get(value) : undefined;
      if (target) window.jrModal?.open(target.id);
    },
  };
}
