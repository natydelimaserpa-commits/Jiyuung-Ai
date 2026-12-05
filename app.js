(() => {
  const $ = (selector) => document.querySelector(selector);
  const welcome = $('#welcome');
  const messages = $('#messages');
  const input = $('#messageInput');
  const form = $('#chatForm');
  const sendButton = $('#sendButton');
  const modal = $('#settingsModal');
  const historyList = $('#historyList');
  const STORAGE_KEY = 'jiyuung_chats_v1';
  const SESSION = window.sessionStorage;
  let chats = loadChats();
  let activeChatId = null;
  let busy = false;
  let toastTimer;
  let thinkDeeper = false;

  function loadChats() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
    catch { return []; }
  }
  function saveChats() { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); }
  function currentChat() { return chats.find(chat => chat.id === activeChatId); }
  function newChat() {
    activeChatId = null;
    messages.replaceChildren();
    welcome.hidden = false;
    input.value = '';
    resizeInput();
    renderHistory();
    input.focus();
  }
  function createChat(firstMessage) {
    const chat = { id: crypto.randomUUID(), title: firstMessage.slice(0, 42).trim() + (firstMessage.length > 42 ? '…' : ''), messages: [], updatedAt: Date.now() };
    chats.unshift(chat);
    activeChatId = chat.id;
    return chat;
  }
  function renderHistory() {
    historyList.replaceChildren();
    chats.forEach(chat => {
      const button = document.createElement('button');
      button.className = `history-item${chat.id === activeChatId ? ' selected' : ''}`;
      button.innerHTML = '<span class="history-icon">◷</span><span class="history-title"></span>';
      button.querySelector('.history-title').textContent = chat.title || 'New conversation';
      button.addEventListener('click', () => openChat(chat.id));
      historyList.append(button);
    });
  }
  function openChat(id) {
    activeChatId = id;
    const chat = currentChat();
    if (!chat) return newChat();
    welcome.hidden = true;
    messages.replaceChildren();
    chat.messages.forEach(message => appendMessage(message.role, message.content, false));
    renderHistory();
    scrollToBottom();
    closeSidebar();
  }
  function appendMessage(role, text, withActions = true) {
    const row = document.createElement('article');
    row.className = `message ${role}`;
    if (role === 'assistant') {
      const avatar = document.createElement('div');
      avatar.className = 'message-avatar'; avatar.textContent = '✳';
      row.append(avatar);
    }
    const content = document.createElement('div');
    content.className = 'message-content'; content.textContent = text;
    row.append(content);
    if (role === 'assistant' && withActions) {
      const actions = document.createElement('div'); actions.className = 'message-actions';
      const copy = document.createElement('button'); copy.className = 'message-action'; copy.textContent = 'Copy';
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(text); showToast('Copied to clipboard'); }
        catch { showToast('Could not access clipboard'); }
      });
      actions.append(copy); content.append(actions);
    }
    messages.append(row);
    return content;
  }
  function showTyping() {
    const row = document.createElement('article'); row.className = 'message assistant'; row.id = 'typingMessage';
    const avatar = document.createElement('div'); avatar.className = 'message-avatar'; avatar.textContent = '✳';
    const indicator = document.createElement('div'); indicator.className = 'typing-indicator';
    indicator.innerHTML = '<span></span><span></span><span></span>';
    row.append(avatar, indicator); messages.append(row); scrollToBottom();
  }
  function scrollToBottom() { requestAnimationFrame(() => { const el = $('#conversation'); el.scrollTop = el.scrollHeight; }); }
  function resizeInput() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`; }
  function showToast(message) {
    const toast = $('#toast'); toast.textContent = message; toast.classList.add('visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('visible'), 2600);
  }
  function openSettings() {
    $('#apiUrl').value = SESSION.getItem('jiyuung_api_url') || 'https://api.openai.com/v1';
    $('#apiKey').value = SESSION.getItem('jiyuung_api_key') || '';
    $('#modelName').value = SESSION.getItem('jiyuung_model') || 'gpt-4o-mini';
    modal.hidden = false; $('#apiUrl').focus();
  }
  function updateModelLabel() {
    const configured = SESSION.getItem('jiyuung_api_key') && SESSION.getItem('jiyuung_model');
    $('#modelLabel').textContent = configured ? SESSION.getItem('jiyuung_model') : 'Choose a model';
    $('.status-dot').classList.toggle('connected', Boolean(configured));
  }
  function saveSettings(event) {
    event.preventDefault();
    const url = $('#apiUrl').value.trim().replace(/\/+$/, '');
    const key = $('#apiKey').value.trim();
    const model = $('#modelName').value.trim();
    if (!url || !key || !model) { showToast('Please fill in the API URL, key, and model.'); return; }
    try { new URL(url); } catch { showToast('Enter a valid API base URL.'); return; }
    SESSION.setItem('jiyuung_api_url', url);
    SESSION.setItem('jiyuung_api_key', key);
    SESSION.setItem('jiyuung_model', model);
    updateModelLabel(); modal.hidden = true; showToast('Model connection saved for this session.'); input.focus();
  }
  function apiErrorMessage(error, responseText = '') {
    if (error instanceof TypeError) return 'Could not reach that API. Check the URL, your connection, and whether the provider allows browser requests (CORS).';
    try {
      const data = JSON.parse(responseText);
      if (data.error?.message) return data.error.message;
    } catch { /* use generic message */ }
    return error.message || 'The model request failed. Check your API settings and try again.';
  }
  async function askModel(chat) {
    const baseUrl = SESSION.getItem('jiyuung_api_url').replace(/\/+$/, '');
    const key = SESSION.getItem('jiyuung_api_key');
    const model = SESSION.getItem('jiyuung_model');
    const endpoint = `${baseUrl}/chat/completions`;
    const apiMessages = chat.messages.map(message => ({ role: message.role, content: message.content }));
    if (thinkDeeper) apiMessages.unshift({ role: 'system', content: 'Think carefully, check your reasoning, and give a clear, well-structured answer. Do not reveal private chain-of-thought; provide a concise explanation of your approach instead.' });
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify({ model, messages: apiMessages, stream: false })
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(apiErrorMessage(new Error(`API returned ${response.status}`), body));
    }
    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) throw new Error('The model returned an empty response. Try again.');
    return answer.trim();
  }
  async function sendMessage(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    if (!SESSION.getItem('jiyuung_api_key')) { openSettings(); showToast('Connect an API model to start chatting.'); return; }
    const chat = currentChat() || createChat(clean);
    welcome.hidden = true;
    chat.messages.push({ role: 'user', content: clean });
    chat.updatedAt = Date.now(); saveChats(); renderHistory();
    appendMessage('user', clean, false);
    input.value = ''; resizeInput(); busy = true; sendButton.disabled = true;
    showTyping(); scrollToBottom();
    try {
      const answer = await askModel(chat);
      $('#typingMessage')?.remove();
      chat.messages.push({ role: 'assistant', content: answer });
      chat.updatedAt = Date.now(); saveChats();
      appendMessage('assistant', answer); scrollToBottom();
    } catch (error) {
      $('#typingMessage')?.remove();
      const message = error.message || apiErrorMessage(error);
      appendMessage('assistant', `I couldn’t get a response. ${message}`);
      showToast('Request failed — check your model connection.');
    } finally { busy = false; sendButton.disabled = false; input.focus(); }
  }

  form.addEventListener('submit', event => { event.preventDefault(); sendMessage(input.value); });
  input.addEventListener('input', resizeInput);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  document.querySelectorAll('.suggestion').forEach(button => button.addEventListener('click', () => { input.value = button.dataset.prompt; resizeInput(); input.focus(); }));
  $('#newChat').addEventListener('click', newChat);
  $('#settingsButton').addEventListener('click', openSettings);
  $('#modelButton').addEventListener('click', openSettings);
  $('#setupModel').addEventListener('click', openSettings);
  $('#closeSettings').addEventListener('click', () => { modal.hidden = true; });
  modal.addEventListener('click', event => { if (event.target === modal) modal.hidden = true; });
  $('#settingsForm').addEventListener('submit', saveSettings);
  $('#toggleKey').addEventListener('click', event => {
    const field = $('#apiKey'); const visible = field.type === 'text'; field.type = visible ? 'password' : 'text'; event.currentTarget.textContent = visible ? 'Show' : 'Hide';
  });
  $('#disconnectModel').addEventListener('click', () => {
    ['jiyuung_api_url', 'jiyuung_api_key', 'jiyuung_model'].forEach(key => SESSION.removeItem(key));
    updateModelLabel(); modal.hidden = true; showToast('Model disconnected.');
  });
  $('#clearHistory').addEventListener('click', () => {
    if (!chats.length) return showToast('There are no chats to clear.');
    if (confirm('Delete all saved chats from this browser?')) { chats = []; saveChats(); newChat(); showToast('Chat history cleared.'); }
  });
  $('#shareButton').addEventListener('click', async () => {
    const chat = currentChat();
    if (!chat) return showToast('Start a conversation before sharing.');
    const text = chat.messages.map(message => `${message.role === 'user' ? 'You' : 'Jiyuung AI'}: ${message.content}`).join('\n\n');
    try { await navigator.clipboard.writeText(text); showToast('Conversation copied to clipboard.'); }
    catch { showToast('Could not access clipboard.'); }
  });
  $('#modeButton').addEventListener('click', () => {
    thinkDeeper = !thinkDeeper;
    $('#modeButton').innerHTML = thinkDeeper ? '<span>✧</span> Think deeper: on <span class="chevron">⌄</span>' : '<span>✧</span> Think deeper <span class="chevron">⌄</span>';
  });
  $('#attachButton').addEventListener('click', () => showToast('File attachments are not available yet.'));
  $('#exploreNav').addEventListener('click', () => showToast('More ways to use Jiyuung are coming soon.'));
  $('#chatsNav').addEventListener('click', () => { newChat(); closeSidebar(); });
  $('#profileButton').addEventListener('click', openSettings);
  const sidebar = $('#sidebar');
  function closeSidebar() { sidebar.classList.remove('open'); $('#backdrop').classList.remove('visible'); }
  $('#openSidebar').addEventListener('click', () => { sidebar.classList.add('open'); $('#backdrop').classList.add('visible'); });
  $('#closeSidebar').addEventListener('click', closeSidebar);
  $('#backdrop').addEventListener('click', closeSidebar);
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); newChat(); }
    if (event.key === 'Escape') { modal.hidden = true; closeSidebar(); }
  });
  updateModelLabel(); renderHistory();
})();
