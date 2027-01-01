import { h, portal } from './dom';

/** A short, polite notification at the bottom of the screen. */
export function toast(message: string, action?: { label: string; onClick: () => void }, timeout = 6000): void {
  const host = portal();
  let region = host.querySelector<HTMLElement>(':scope > .toasts');
  if (!region) {
    region = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    host.append(region);
  }
  const item = h(
    'div',
    { class: 'toast' },
    h('span', {}, message),
    action
      ? h(
          'button',
          {
            class: 'btn small',
            type: 'button',
            onclick: () => {
              item.remove();
              action.onClick();
            },
          },
          action.label,
        )
      : null,
  );
  region.append(item);
  window.setTimeout(() => {
    item.classList.add('leaving');
    window.setTimeout(() => item.remove(), 300);
  }, timeout);
}

/** Remove notifications that offer an action (e.g. Undo), when they no longer apply (another map opened). */
export function clearToastActions(): void {
  portal()
    .querySelectorAll(':scope > .toasts > .toast')
    .forEach((t) => {
      if (t.querySelector('button')) t.remove();
    });
}
