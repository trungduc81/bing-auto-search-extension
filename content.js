
async function simulateTyping(element, text) {
  for (const char of text) {
    if (!element.isConnected) throw new Error('missingBox');
    element.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
    element.setRangeText(char, element.value.length, element.value.length, 'end');
    element.dispatchEvent(new InputEvent('input', { data: char, inputType: 'insertText', bubbles: true }));
    element.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, randomInterval(60, 180)));
  }
}

function randomScroll() {
  return new Promise((resolve) => {
    const scrollDown = Math.floor(Math.random() * 500) + 200;
    window.scrollBy({ top: scrollDown, behavior: 'smooth' });
    
    setTimeout(() => {
      const scrollUp = Math.floor(Math.random() * 200) + 50;
      window.scrollBy({ top: -scrollUp, behavior: 'smooth' });
      setTimeout(resolve, Math.random() * 1500 + 500);
    }, Math.random() * 2000 + 1000);
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'search') {
    prepareSearch(msg.query).then(form => {
      sendResponse({ ok: true });
      form.requestSubmit();
    }, err => {
      const code = err.message === 'missingBox' ? 'missingBox' : 'submitFailed';
      sendResponse({ ok: false, code, error: chrome.i18n.getMessage(code) });
    });
    return true;
  } else if (msg.action === 'scroll') {
    randomScroll().then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }
});

async function prepareSearch(query) {
  const selectors = ['#sb_form_q', 'input[name="q"]', '#searchbox_input'];
  let searchBox = null;

  for (const sel of selectors) {
    searchBox = document.querySelector(sel);
    if (searchBox) break;
  }

  if (!searchBox) {
    throw new Error('missingBox');
  }

  searchBox.focus();
  searchBox.value = '';
  searchBox.dispatchEvent(new Event('input', { bubbles: true }));
  
  await simulateTyping(searchBox, query);

  const form = searchBox.form;
  if (!form || searchBox.value !== query) {
    throw new Error('submitFailed');
  }
  return form;
}
