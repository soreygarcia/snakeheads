import { h } from './dom';
import { t } from '../i18n';
import { icon } from './icons';

function hasFiles(event: DragEvent): boolean {
  return !!event.dataTransfer && [...event.dataTransfer.types].includes('Files');
}

/** Lets the user drop a JSON file anywhere on the viewer. */
export function installDropzone(target: HTMLElement, onFile: (file: File) => void, signal: AbortSignal): void {
  const overlay = h(
    'div',
    { class: 'drop-overlay', hidden: true, 'aria-hidden': 'true' },
    h('div', { class: 'drop-card' }, icon('open', 28), h('p', {}, t('Drop a project file to open it', 'Suelta un archivo de proyecto para abrirlo'))),
  );
  target.append(overlay);
  signal.addEventListener('abort', () => overlay.remove());
  let depth = 0;
  const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    target.addEventListener(type, fn, { signal });

  on('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    overlay.hidden = false;
  });
  on('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'copy';
  });
  on('dragleave', (e) => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) overlay.hidden = true;
  });
  on('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    overlay.hidden = true;
    const file = e.dataTransfer!.files[0];
    if (file) onFile(file);
  });
}
