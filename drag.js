(function () {
  'use strict';

  if (typeof window.initEtherDrag === 'function') {
    window.initEtherDrag();
    return;
  }

  const STORAGE_KEY = 'ether_card_pos';
  const bound = new WeakSet();
  let activeCard = null;
  let activeDrag = null;

  function findCard() {
    const root = document.body || document.documentElement;
    if (root) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.includes('ETHER')) continue;
        const textEl = node.parentElement;
        if (!textEl || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(textEl.tagName)) continue;
        for (let el = textEl; el && el !== document.body; el = el.parentElement) {
          if (el.id === 'ether-card' || el.style.position === 'fixed' || getComputedStyle(el).position === 'fixed') {
            return { card: el, textEl: textEl };
          }
        }
      }
    }
    const fallback = document.getElementById('ether-card');
    return fallback ? { card: fallback, textEl: null } : null;
  }

  function clamp(card, left, top) {
    const rect = card.getBoundingClientRect();
    return {
      left: Math.max(0, Math.min(left, Math.max(0, window.innerWidth - rect.width))),
      top: Math.max(0, Math.min(top, Math.max(0, window.innerHeight - rect.height)))
    };
  }

  function place(card, left, top) {
    card.style.position = 'fixed';
    card.style.transform = 'none';
    card.style.left = left + 'px';
    card.style.top = top + 'px';
  }

  function readPosition() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const pos = JSON.parse(raw);
        if (pos && typeof pos.top === 'number' && typeof pos.left === 'number' &&
            Number.isFinite(pos.top) && Number.isFinite(pos.left)) return pos;
        return null;
      }
      // Preserve a position saved by the previous inline dragging code.
      const legacy = localStorage.getItem('etherCardPos');
      if (legacy) {
        const pos = JSON.parse(legacy);
        const top = parseFloat(pos && pos.top);
        const left = parseFloat(pos && pos.left);
        if (Number.isFinite(top) && Number.isFinite(left)) return { top: top, left: left };
      }
    } catch (e) {}
    return null;
  }

  function stopDrag(save) {
    if (!activeDrag) return;
    const drag = activeDrag;
    activeDrag = null;
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('mouseup', onUp);
    window.removeEventListener('blur', onBlur);
    drag.header.style.cursor = 'grab';
    if (save) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          top: parseFloat(drag.card.style.top),
          left: parseFloat(drag.card.style.left)
        }));
      } catch (e) {}
    }
  }

  function onMove(e) {
    if (!activeDrag) return;
    const pos = clamp(activeDrag.card, e.clientX - activeDrag.offsetX, e.clientY - activeDrag.offsetY);
    place(activeDrag.card, pos.left, pos.top);
  }

  function onUp() {
    stopDrag(true);
  }

  function onBlur() {
    stopDrag(true);
  }

  function initEtherDrag() {
    if (activeCard && activeCard.isConnected) return activeCard;

    const found = findCard();
    if (!found) return null;
    const card = found.card;
    if (bound.has(card)) {
      activeCard = card;
      return card;
    }

    let header = card.querySelector('#ether-drag, .ether-header, [class*="ETHER"]');
    if (!header && found.textEl) {
      header = found.textEl;
      while (header.parentElement && header.parentElement !== card) header = header.parentElement;
    }
    if (!header) header = card.firstElementChild;
    if (!header) return null;

    bound.add(card);
    activeCard = card;
    header.style.cursor = 'grab';
    header.style.userSelect = 'none';

    const saved = readPosition();
    if (saved) {
      const pos = clamp(card, saved.left, saved.top);
      place(card, pos.left, pos.top);
    }

    header.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      if (e.target.closest('button, input, select, textarea, a')) return;
      e.preventDefault();
      if (activeDrag) stopDrag(true);

      const rect = card.getBoundingClientRect();
      place(card, rect.left, rect.top);
      activeDrag = {
        card: card,
        header: header,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top
      };
      header.style.cursor = 'grabbing';
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      window.addEventListener('blur', onBlur);
    });

    return card;
  }

  window.initEtherDrag = initEtherDrag;

  const observer = new MutationObserver(function (mutations) {
    if (activeCard && activeCard.isConnected) return;
    if (activeDrag && !activeDrag.card.isConnected) stopDrag(false);
    activeCard = null;
    if (mutations.some(function (m) { return m.addedNodes.length > 0; })) initEtherDrag();
  });
  observer.observe(document, { childList: true, subtree: true });

  initEtherDrag();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEtherDrag, { once: true });
  }
  window.addEventListener('load', initEtherDrag, { once: true });
})();
