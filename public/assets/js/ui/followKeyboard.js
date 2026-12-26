/**
 * The keyboard of a phone lies over fixed elements. Sets two variables on `root`: --keyboard-lift, how far it has to
 * move up, and --keyboard-room, the height that is left of the window.
 */
export function followKeyboard(root) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const update = () => {
    root.style.setProperty('--keyboard-lift', `${Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))}px`);
    root.style.setProperty('--keyboard-room', `${Math.round(viewport.height)}px`);
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}
