import demoMapUrl from './assets/demo-map.svg?url';

// Temporary A-owned asset adapter. No marker, album, storage or pan/zoom logic.
// This is NOT C's createCampusMap implementation.
export async function mountDemoMap({ container }) {
  const response = await fetch(demoMapUrl);
  if (!response.ok) throw new Error(`Demo map: ${response.status}`);
  const parsed = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
  if (parsed.querySelector('parsererror')) throw new Error('Invalid demo SVG');
  const surface = document.importNode(parsed.documentElement, true);
  surface.classList.add('mh-app-preview-map');
  surface.setAttribute('role', 'img');
  surface.setAttribute('aria-label', 'demo 校园地图，包含图书馆、教学楼、青年园、学生宿舍、校门与运动场');
  container.replaceChildren(surface);
  const events = new EventTarget();
  const expand = () => events.dispatchEvent(new Event('expand-request'));
  // Preview-only stand-in for C's double-click detection. Single click stays free for
  // B's tap, so this adapter listens to dblclick only and emits no tap, pan or zoom.
  surface.addEventListener('dblclick', expand);
  return {
    surface,
    overlay: surface.querySelector('#markers'),
    coordinateSize: { width: 1000, height: 540 },
    resize() {}, // Static SVG scales with its container; C will supply real resize.
    on(name, handler) {
      events.addEventListener(name, handler);
      return () => events.removeEventListener(name, handler);
    },
    destroy() {
      surface.removeEventListener('dblclick', expand);
      surface.remove();
    },
  };
}
