/** 唯一的包豪斯主题；样式由入口 HTML 静态引入，兼容构建后的文件名。 */
export function initTheme() {
  document.documentElement.dataset.style = '6';
  const syncColor = () => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--t-page').trim();
    if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  };
  document.querySelector('#theme-link')?.addEventListener('load', syncColor);
  window.addEventListener('load', syncColor, { once: true });
  syncColor();
}
