export function trackOverlayBounds(dialog, controls) {
  const desktop = window.bubbyDesktop;
  if (!desktop?.setInteractiveBounds) return;
  let previous;
  function update() {
    const elements = dialog.open ? [dialog] : controls;
    const bounds = [];
    if (!document.hidden) {
      for (const element of elements) {
        const rect = element.getBoundingClientRect();
        const x = Math.max(0, Math.floor(rect.left));
        const y = Math.max(0, Math.floor(rect.top));
        const width = Math.min(innerWidth, Math.ceil(rect.right)) - x;
        const height = Math.min(innerHeight, Math.ceil(rect.bottom)) - y;
        if (width > 0 && height > 0) bounds.push({x, y, width, height});
      }
    }
    const signature = JSON.stringify(bounds);
    if (signature !== previous) {
      desktop.setInteractiveBounds(bounds);
      previous = signature;
    }
  }
  const sizes = new ResizeObserver(update);
  for (const element of [dialog, ...controls]) sizes.observe(element);
  const changes = new MutationObserver(update);
  changes.observe(document.body, {attributes:true, attributeFilter:['class']});
  changes.observe(dialog, {attributes:true, attributeFilter:['open']});
  window.addEventListener('resize', update);
  document.addEventListener('visibilitychange', update);
  update();
}
