let portalRoot: HTMLElement | null = null;

/**
 * Dialogs and notifications are added inside the viewer's root element (not the
 * page body), so its scoped styles apply when it is embedded in another page.
 * The app that was used last owns the portal.
 */
export function setPortal(el: HTMLElement | null): void {
  portalRoot = el;
}

export function portal(): HTMLElement {
  return portalRoot?.isConnected ? portalRoot : document.body;
}

export type Child = Node | string | number | null | undefined | false;

type Attrs = Record<string, unknown>;

/** Tiny hyperscript helper: h('button', { class: 'btn', onclick: fn }, 'Label'). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key === 'class') {
      el.className = String(value);
    } else if (value === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'number' ? String(child) : child);
  }
}

/** True when the keyboard event comes from a place where the user is typing text. */
export function isTyping(event: KeyboardEvent): boolean {
  const el = event.target as HTMLElement | null;
  if (!el) return false;
  // A checkbox or radio button takes no text: shortcuts still work there.
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}
