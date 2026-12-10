export function connectMapShell({ map }) {
  const page = document.querySelector('#page-shell');
  const slot = document.querySelector('#map-slot');
  const shell = document.querySelector('#map-shell');
  const overlay = document.querySelector('#map-overlay');
  const expandButton = document.querySelector('#expand-map');
  const exploreButton = document.querySelector('#explore-map');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let expanded = false, savedScroll = 0, savedFocus, animation, revision = 0;
  const frame = r => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });

  function syncMapMode(next) {
    map.setInteraction?.(next);
    const width = Number(map.coordinateSize?.width);
    const height = Number(map.coordinateSize?.height);
    if (!width || !height || !map.setFrame) return;
    const rect = [0, 0, width, height];
    map.setFrame(next ? { type: 'fit', rect } : { type: 'fixed', viewBox: rect });
  }

  function finishClosed() {
    slot.append(shell);
    shell.classList.remove('mh-app-map-expanded');
    shell.removeAttribute('style');
    shell.removeAttribute('role');
    shell.removeAttribute('aria-modal');
    page.inert = false;
    overlay.hidden = true;
    slot.style.height = '';
    document.body.classList.remove('mh-app-is-expanded', 'mh-app-map-closing');
    window.scrollTo({ top: savedScroll, behavior: 'instant' });
    if (savedFocus?.isConnected) savedFocus.focus({ preventScroll: true });
    map.resize();
    syncMapMode(false);
  }

  async function setExpanded(next) {
    if (next === expanded) return;
    const current = shell.getBoundingClientRect();
    const roundness = getComputedStyle(shell).borderRadius;
    const ticket = ++revision;
    animation?.cancel();
    expanded = next;
    if (!next) map.setInteraction?.(false);
    if (next && overlay.hidden) {
      savedScroll = window.scrollY;
      savedFocus = document.activeElement;
      slot.style.height = `${current.height}px`;
      overlay.hidden = false;
      overlay.append(shell);
      shell.classList.add('mh-app-map-expanded');
      shell.setAttribute('role', 'dialog');
      shell.setAttribute('aria-modal', 'true');
      page.inert = true;
      document.body.classList.add('mh-app-is-expanded');
    }
    document.body.classList.toggle('mh-app-map-closing', !next);
    expandButton.setAttribute('aria-label', next ? '返回页面' : '展开地图');
    expandButton.setAttribute('aria-expanded', String(next));
    const target = next ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : slot.getBoundingClientRect();
    const end = { ...frame(target), borderRadius: next ? '0px' : '14px' };
    Object.assign(shell.style, { position: 'fixed', margin: '0', ...end });
    map.resize();
    if (next) expandButton.focus({ preventScroll: true });
    if (!reduceMotion.matches) {
      // Animate the persistent module container, not a clone or screenshot.
      animation = shell.animate([{ ...frame(current), borderRadius: roundness }, end], {
        duration: next ? 1050 : 800, easing: 'cubic-bezier(.76, 0, .24, 1)',
      });
      try { await animation.finished; } catch { return; }
    }
    if (ticket !== revision) return;
    animation = null;
    if (next) {
      Object.assign(shell.style, { width: '100%', height: '100%' });
      map.resize();
      syncMapMode(true);
    } else finishClosed();
  }
  const toggle = () => setExpanded(!expanded);
  const open = () => setExpanded(true);
  const unsubscribe = map.on('expand-request', open);
  expandButton.addEventListener('click', toggle);
  exploreButton.addEventListener('click', open);
  function onKeyDown(event) {
    if (overlay.hidden || event.defaultPrevented || document.querySelector('dialog[open], #modal-container [aria-modal="true"]')) return;
    if (event.key === 'Escape') { event.preventDefault(); setExpanded(false); }
    if (event.key === 'Tab') {
      const items = [...shell.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]')].filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === shell)) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
  }
  document.addEventListener('keydown', onKeyDown);
  const onWindowResize = () => map.resize();
  window.addEventListener('resize', onWindowResize);
  syncMapMode(false);
  return { destroy() {
    ++revision;
    animation?.cancel();
    if (!overlay.hidden) finishClosed();
    unsubscribe();
    expandButton.removeEventListener('click', toggle);
    exploreButton.removeEventListener('click', open);
    document.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onWindowResize);
  } };
}
