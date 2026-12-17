export const beginChatHoldPress = (event, { item, mine, quote, onHold }) => {
  if (event.button != null && event.button !== 0) return;
  if (String(item?.id || '').startsWith('local-')) return;
  const node = event.currentTarget;
  const startX = event.clientX;
  const startY = event.clientY;
  const timer = window.setTimeout(() => {
    if (!node.isConnected) return;
    const block = node.querySelector('.chat-block') || node;
    const glyph = block.classList?.contains('is-emoji')
      && !block.classList.contains('is-anim')
      && !block.classList.contains('is-gif')
      ? block.querySelector('.chat-emoji-still, .chat-emoji-solo, .chat-block-text')
      : null;
    const rect = (glyph || block).getBoundingClientRect();
    window.dispatchEvent(new Event('violet-chat-hold-open'));
    onHold?.({
      item,
      mine,
      quote,
      anchor: {
        top: rect.top,
        left: rect.left,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
      },
    });
    const blockClick = (click) => {
      click.preventDefault();
      click.stopPropagation();
    };
    window.addEventListener('click', blockClick, true);
    window.setTimeout(() => window.removeEventListener('click', blockClick, true), 600);
  }, 420);
  const move = (ev) => {
    if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= 10) return;
    window.clearTimeout(timer);
    end();
  };
  const end = () => {
    window.clearTimeout(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
};
