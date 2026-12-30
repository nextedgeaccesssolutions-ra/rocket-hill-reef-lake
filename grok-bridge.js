(() => {
  'use strict';
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.type !== 'ether-grok-errors' || typeof msg.text !== 'string') return;
    try {
      const candidates = [...document.querySelectorAll('textarea, [contenteditable="true"][role="textbox"], [contenteditable="true"]')];
      const editor = candidates.find(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !el.disabled && !el.readOnly;
      });
      if (!editor) {
        sendResponse({ ok: false, reason: 'Grok chat input not found' });
        return;
      }
      const current = editor instanceof HTMLTextAreaElement ? editor.value : editor.textContent;
      if ((current || '').trim()) {
        sendResponse({ ok: false, reason: 'Grok chat input already contains a draft' });
        return;
      }
      const text = msg.text.slice(0, 12000);
      if (editor instanceof HTMLTextAreaElement) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        setter.call(editor, text);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        editor.focus({ preventScroll: true });
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand('insertText', false, text);
        if (!(editor.textContent || '').trim()) {
          editor.textContent = text;
          editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
        }
      }
      const inserted = editor instanceof HTMLTextAreaElement ? editor.value : editor.textContent;
      if (!(inserted || '').includes('Ether trading extension error report')) {
        sendResponse({ ok: false, reason: 'Could not insert the error report into Grok' });
        return;
      }
      // The user reviews and sends the draft.
      sendResponse({ ok: true, delivered: 'draft' });
    } catch (e) {
      sendResponse({ ok: false, reason: e.message });
    }
  });
})();
