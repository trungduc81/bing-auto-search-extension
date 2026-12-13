
function simulateTyping(element, text, speedMs) {
  return new Promise((resolve) => {
    let i = 0;
    function typeNext() {
      if (i < text.length) {
        const char = text[i];
        
        element.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
        element.value += char;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new KeyboardEvent('keyup', { key: char, bubbles: true }));
        
        i++;
        const delay = speedMs + Math.floor(Math.random() * speedMs * 0.8) - speedMs * 0.3;
        setTimeout(typeNext, Math.max(20, delay));
      } else {
        resolve();
      }
    }
    typeNext();
  });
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
    performSearch(msg.query, msg.typingSpeed).then(() => {
      sendResponse({ ok: true });
    }).catch((err) => {
      sendResponse({ ok: false, error: err.message });
    });
    return true;
  } else if (msg.action === 'scroll') {
    randomScroll().then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }
});

async function performSearch(query, typingSpeed) {
  const selectors = ['#sb_form_q', 'input[name="q"]', '#searchbox_input'];
  let searchBox = null;

  for (const sel of selectors) {
    searchBox = document.querySelector(sel);
    if (searchBox) break;
  }

  if (!searchBox) {
    throw new Error(chrome.i18n.getMessage('missingBox'));
  }

  searchBox.focus();
  searchBox.value = '';
  searchBox.dispatchEvent(new Event('input', { bubbles: true }));
  
  await new Promise(r => setTimeout(r, 300 + Math.random() * 500));

  await simulateTyping(searchBox, query, typingSpeed);
  
  await new Promise(r => setTimeout(r, 500 + Math.random() * 1000));

  const form = searchBox.closest('form');
  if (form) {
    form.submit();
  } else {
    searchBox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
  }
}
