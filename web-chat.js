(() => {
  const chat = document.getElementById('webChat');
  const list = document.getElementById('webChatMessages');
  const form = document.getElementById('webChatForm');
  const status = document.getElementById('webChatStatus');
  const send = form.querySelector('button');
  const nameField = form.elements.namedItem('name');
  const textField = form.elements.namedItem('text');
  let requestInProgress = false;
  let renderedIds = '';

  async function request(options) {
    const response = await fetch('/api/chat', { cache: 'no-store', signal: AbortSignal.timeout(15000), ...options });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Chat unavailable.');
    if (!Array.isArray(result.messages)) throw new Error('Chat unavailable.');
    return result.messages;
  }

  function render(messages) {
    chat.hidden = false;
    const ids = messages.map(message => message.id).join(',');
    if (ids === renderedIds && list.childElementCount) return;
    renderedIds = ids;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 32;
    const firstPaint = !list.childElementCount;
    const rows = messages.map(message => {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = message.name + (message.source === 'minecraft' ? '' : ' · Web');
      row.append(name, document.createTextNode('  ' + message.text));
      return row;
    });
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = 'No recent messages.';
      rows.push(empty);
    }
    list.replaceChildren(...rows);
    if (atBottom || firstPaint) list.scrollTop = list.scrollHeight;
  }

  async function refresh() {
    if (document.hidden || requestInProgress || send.disabled) return;
    requestInProgress = true;
    try {
      const messages = await request();
      if (!send.disabled) render(messages);
    }
    catch { /* Keep the last visible messages through transient failures. */ }
    finally { requestInProgress = false; }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    send.disabled = true;
    status.textContent = 'Sending…';
    try {
      render(await request({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nameField.value.trim() || 'Guest', text: textField.value.trim() }),
      }));
      textField.value = '';
      status.textContent = 'Message sent.';
      textField.focus();
    } catch (error) {
      status.textContent = error.name === 'TimeoutError' ? 'Sending timed out. Check the chat before retrying.'
        : error instanceof SyntaxError ? 'The chat server returned an unexpected response.' : error.message;
    } finally {
      send.disabled = false;
    }
  });
  refresh();
  setInterval(refresh, 6000);
})();
