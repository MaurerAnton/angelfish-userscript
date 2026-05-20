// ==UserScript==
// @name         Copilot Chat Summarizer
// @namespace    angelfish-userscripts
// @version      1.1
// @description  Summarize between Copilot chats
// @match        https://copilot.microsoft.com/*
// @match        https://www.bing.com/chat*
// ==/UserScript==

(function () {
  'use strict';

  // CSS for Angelfish (injects via GM_addStyle polyfill — provided by angelfish loader)
  GM_addStyle(`
    .cp-sum-btn {
      position: fixed; bottom: 28px; right: 28px; z-index: 99999;
      background: #4f46e5; color: #fff; border: none; border-radius: 10px;
      padding: 10px 18px; font-size: 14px; font-family: system-ui;
      cursor: pointer; box-shadow: 0 2px 12px rgba(79,70,229,0.4);
      transition: opacity 0.2s; opacity: 0.85;
    }
    .cp-sum-btn:hover { opacity: 1; }
    .cp-sum-modal {
      position: fixed; inset: 0; z-index: 999999;
      background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center;
    }
    .cp-sum-modal-box {
      background: #1e1e2e; color: #cdd6f4; border-radius: 16px;
      padding: 24px; max-width: 700px; width: 90%; max-height: 80vh;
      overflow-y: auto; font-family: system-ui; font-size: 13px;
      box-shadow: 0 8px 40px rgba(0,0,0,0.5);
    }
    .cp-sum-modal-box h3 { margin: 0 0 12px; color: #cba6f7; font-size: 16px; }
    .cp-sum-modal-box pre {
      background: #181825; border-radius: 8px; padding: 14px;
      white-space: pre-wrap; word-break: break-word;
      font-size: 12px; line-height: 1.55; max-height: 50vh; overflow-y: auto;
    }
    .cp-sum-modal-box button {
      background: #4f46e5; color: #fff; border: none;
      border-radius: 8px; padding: 8px 16px; margin: 8px 6px 0 0;
      cursor: pointer; font-size: 13px;
    }
    .cp-sum-modal-box button.cp-close { background: #45475a; }
    .cp-sum-badge {
      position: fixed; bottom: 58px; right: 28px; z-index: 99999;
      background: #1e1e2e; color: #a6adc8; font-size: 11px;
      padding: 4px 10px; border-radius: 6px; font-family: system-ui;
    }
  `);

  var STORE_KEY = 'cp_summaries';

  function getMessages() {
    var selectors = [
      '[class*="message"]', '[class*="turn"]', '[class*="bubble"]',
      '[data-content="ai-message"]', '[role="log"] > div',
      'div[class*="response"]', 'div[class*="chat-message"]',
      '[class*="ac-container"] > div', '[class*="bt_slot"]',
      'cib-message', 'cib-message-group', 'cib-shared',
    ];
    for (var s = 0; s < selectors.length; s++) {
      var nodes = document.querySelectorAll(selectors[s]);
      if (nodes.length >= 2) {
        var result = [];
        for (var i = 0; i < nodes.length; i++) {
          result.push({ text: (nodes[i].textContent || '').trim(), html: nodes[i].innerHTML || '' });
        }
        return result;
      }
    }
    var main = document.querySelector('main, [role="main"], #b_sycFocusContainer');
    var root = main || document.body;
    var texts = [];
    root.querySelectorAll('p, pre, li, h1, h2, h3, h4, div[class*="content"]').forEach(function(el) {
      var t = (el.textContent || '').trim();
      if (t && t.length > 30) texts.push(t);
    });
    return texts.length ? texts.map(function(t) { return { text: t, html: '' }; }) : [];
  }

  function extractChat() {
    var msgs = getMessages();
    if (msgs.length === 0) return null;
    var lines = msgs.map(function(m, i) {
      var role = (i % 2 === 0) ? 'USER' : 'COPILOT';
      return '### ' + role + '\n' + m.text;
    });
    return lines.join('\n\n');
  }

  function summarise(chatText) {
    var stopWords = ['the','a','an','is','are','was','were','be','been',
      'being','have','has','had','do','does','did','will','would','could',
      'should','may','might','can','shall','to','of','in','for','on','with',
      'at','by','from','as','into','through','during','before','after',
      'above','below','between','under','again','further','then','once',
      'here','there','when','where','why','how','all','both','each',
      'few','more','most','other','some','such','no','not','only','own',
      'same','so','than','too','very','just','that','this','it','its',
      'and','but','or','if','because','about','up','out','now','also'];
    var sentences = chatText.split(/(?<=[.!?])\s+/);
    var total = sentences.length;
    if (total <= 3) return chatText;
    var scored = sentences.map(function(s) {
      var words = s.toLowerCase().split(/\W+/).filter(function(w) {
        return w.length > 2 && stopWords.indexOf(w) === -1;
      });
      var tech = (s.match(/```|function|class|import|export|const|let|var|def |fn |async|await|return/g) || []).length;
      var unique = new Set(words).size;
      return { s: s, score: words.length * 0.5 + unique * 1.2 + tech * 3 };
    });
    scored.sort(function(a, b) { return b.score - a.score; });
    var keep = Math.min(15, Math.max(3, Math.floor(total * 0.6)));
    var top = scored.slice(0, keep);
    top.sort(function(a, b) { return chatText.indexOf(a.s) - chatText.indexOf(b.s); });
    return top.map(function(x) { return x.s; }).join('\n\n');
  }

  function escapeHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function showModal(title, content) {
    removeModal();
    var modal = document.createElement('div'); modal.className = 'cp-sum-modal';
    modal.innerHTML =
      '<div class="cp-sum-modal-box">' +
      '<h3>' + escapeHtml(title) + '</h3>' +
      '<pre>' + escapeHtml(content) + '</pre>' +
      '<button class="cp-copy-btn">Copy</button>' +
      '<button class="cp-prompt-btn">Copy as prompt</button>' +
      '<button class="cp-close">Close</button>' +
      '</div>';
    document.body.appendChild(modal);
    modal.querySelector('.cp-close').onclick = removeModal;
    modal.querySelector('.cp-copy-btn').onclick = function() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(content);
      }
      modal.querySelector('.cp-copy-btn').textContent = 'Copied!';
      setTimeout(function() { modal.querySelector('.cp-copy-btn').textContent = 'Copy'; }, 1500);
    };
    modal.querySelector('.cp-prompt-btn').onclick = function() {
      var prompt = 'Continuing from previous session. Here is the context:\n\n<summary>\n' + content + '\n</summary>\n\nPlease acknowledge you have this context and wait for my next instruction.';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(prompt);
      }
      modal.querySelector('.cp-prompt-btn').textContent = 'Copied!';
      setTimeout(function() { modal.querySelector('.cp-prompt-btn').textContent = 'Copy as prompt'; }, 1500);
    };
    modal.onclick = function(e) { if (e.target === modal) removeModal(); };
  }

  function removeModal() {
    var modals = document.querySelectorAll('.cp-sum-modal');
    for (var i = 0; i < modals.length; i++) modals[i].remove();
  }

  function doSummarize() {
    var chat = extractChat();
    if (!chat || chat.length < 80) {
      showModal('Not enough content', 'Need at least a few messages in the chat. Keep chatting first.');
      return;
    }
    var summary = summarise(chat);
    var store = JSON.parse(GM_getValue(STORE_KEY, '[]'));
    store.push({ date: new Date().toISOString(), summary: summary, full: chat });
    if (store.length > 20) store.shift();
    GM_setValue(STORE_KEY, JSON.stringify(store));
    showModal('Chat Summary', summary);
    updateBadge();
  }

  function showHistory() {
    var store = JSON.parse(GM_getValue(STORE_KEY, '[]'));
    if (store.length === 0) {
      showModal('History empty', 'No saved summaries yet.');
      return;
    }
    var list = store.map(function(item, i) {
      return (i + 1) + '. [' + item.date.slice(0,16).replace('T',' ') + ']\n' +
        item.summary.slice(0, 300) + (item.summary.length > 300 ? '...' : '');
    }).join('\n\n---\n\n');
    var modal = document.createElement('div'); modal.className = 'cp-sum-modal';
    var buttonsHtml = store.map(function(item, i) {
      return '<button class="cp-hist-btn" data-idx="' + i + '">Load #' + (i + 1) + '</button>';
    }).join('');
    modal.innerHTML =
      '<div class="cp-sum-modal-box">' +
      '<h3>Saved Summaries (' + store.length + ')</h3>' +
      '<pre>' + escapeHtml(list) + '</pre>' +
      buttonsHtml +
      '<button class="cp-hist-del">Delete all</button>' +
      '<button class="cp-close">Close</button>' +
      '</div>';
    document.body.appendChild(modal);
    modal.querySelector('.cp-close').onclick = removeModal;
    modal.querySelector('.cp-hist-del').onclick = function() {
      if (confirm('Delete all saved summaries?')) { GM_setValue(STORE_KEY, '[]'); removeModal(); updateBadge(); }
    };
    var histBtns = modal.querySelectorAll('.cp-hist-btn');
    for (var j = 0; j < histBtns.length; j++) {
      histBtns[j].onclick = (function(idx) {
        return function() {
          var item = store[idx];
          showModal('Summary #' + (idx + 1), item.summary);
        };
      })(parseInt(histBtns[j].dataset.idx));
    }
    modal.onclick = function(e) { if (e.target === modal) removeModal(); };
  }

  function updateBadge() {
    var badge = document.getElementById('cp-sum-badge');
    if (!badge) {
      badge = document.createElement('div'); badge.id = 'cp-sum-badge'; badge.className = 'cp-sum-badge';
      document.body.appendChild(badge);
    }
    var store = JSON.parse(GM_getValue(STORE_KEY, '[]'));
    badge.textContent = store.length ? store.length + ' summaries' : '';
    badge.style.display = store.length ? '' : 'none';
  }

  function addButtons() {
    if (document.getElementById('cp-sum-btn')) return;
    var btn = document.createElement('button'); btn.id = 'cp-sum-btn'; btn.className = 'cp-sum-btn';
    btn.textContent = 'Summarize';
    btn.onclick = doSummarize;
    btn.oncontextmenu = function(e) { e.preventDefault(); showHistory(); };
    document.body.appendChild(btn);
    updateBadge();
  }

  // Wait for page to load, then keep retrying for SPA navigation
  var attempts = 0;
  var init = setInterval(function() {
    if (document.body && (document.querySelector('main') || document.querySelector('[role="main"]') || attempts > 20)) {
      clearInterval(init);
      addButtons();
    }
    attempts++;
  }, 800);

  // Re-run on DOM changes (Angelfish SPA navigation)
  new MutationObserver(function() {
    if (!document.getElementById('cp-sum-btn')) addButtons();
  }).observe(document.body, { childList: true, subtree: true });

})();
