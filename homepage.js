(() => {
  const serverAddress = 'play.alliummc.online';
  const heads = document.getElementById('playerHeads');
  const count = document.getElementById('onlineCount');
  const serverState = document.getElementById('serverState');
  const serverDot = document.getElementById('serverDot');
  const serverVersion = document.getElementById('serverVersion');
  const discordOnline = document.getElementById('discordOnline');
  const copyButton = document.getElementById('homeCopyAddress');
  const copyFeedback = document.getElementById('copyFeedback');

  async function getJson(url) {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Status request failed');
    return response.json();
  }

  function playerNotice(message) {
    const notice = document.createElement('p');
    notice.textContent = message;
    heads.append(notice);
  }

  function renderPlayers(players) {
    const online = Number(players?.online ?? 0);
    const capacity = Number(players?.max ?? 0);
    const sample = Array.isArray(players?.list) ? players.list : [];
    const uniquePlayers = new Map();
    for (const player of sample) {
      const name = player.name_clean || player.name_raw;
      if (/^[A-Za-z0-9_]{1,16}$/.test(name ?? '')) uniquePlayers.set(name.toLowerCase(), player);
    }
    const shown = [...uniquePlayers.values()].slice(0, Math.min(online, 50));
    count.textContent = capacity > 0 ? online + ' / ' + capacity : String(online);
    heads.replaceChildren();
    if (online === 0) {
      playerNotice('Nobody is online right now.');
      return;
    }
    if (!shown.length) {
      playerNotice('Online names are unavailable.');
      return;
    }
    const list = document.createElement('ul');
    list.className = 'home-players';
    for (const player of shown) {
      const name = player.name_clean || player.name_raw;
      const row = document.createElement('li');
      const head = document.createElement('img');
      head.alt = '';
      head.loading = 'lazy';
      head.src = 'https://api.mcskin.me/head/' + encodeURIComponent(player.uuid || name) + '?size=28';
      head.addEventListener('error', () => { head.src = '/assets/allium-flower.png'; }, { once: true });
      row.append(head, document.createTextNode(name));
      list.append(row);
    }
    heads.append(list);
    if (online > shown.length) playerNotice('Showing ' + shown.length + ' of ' + online + ' online.');
  }

  async function refreshMinecraft() {
    try {
      const status = await getJson('https://api.mcstatus.io/v2/status/java/' + serverAddress);
      serverState.textContent = status.online ? 'Online' : 'Offline';
      serverDot.className = 'status-dot ' + (status.online ? 'online' : 'offline');
      serverVersion.textContent = status.online && status.version?.name_clean
        ? status.version.name_clean : 'Minecraft Java Edition';
      if (status.online) renderPlayers(status.players);
      else {
        count.textContent = '—';
        heads.replaceChildren();
        playerNotice('The server is offline.');
      }
    } catch {
      serverState.textContent = 'Status unavailable';
      serverDot.className = 'status-dot unknown';
      serverVersion.textContent = 'Minecraft Java Edition';
      count.textContent = '—';
      heads.replaceChildren();
      playerNotice('Player count is unavailable.');
    }
  }

  async function loadDiscord() {
    try {
      const invite = await getJson('https://discord.com/api/v10/invites/eySfvMJ?with_counts=true');
      if (typeof invite.approximate_presence_count === 'number') {
        discordOnline.textContent = invite.approximate_presence_count.toLocaleString() + ' online on Discord';
      }
    } catch {
      // The invite link stays usable without a presence count.
    }
  }

  let copyTimer;
  copyButton.addEventListener('click', async () => {
    clearTimeout(copyTimer);
    try {
      await navigator.clipboard.writeText(serverAddress);
      copyButton.textContent = 'Copied';
      copyFeedback.textContent = 'Server address copied.';
    } catch {
      copyFeedback.textContent = 'Could not copy. The server address is ' + serverAddress + '.';
      copyButton.textContent = 'Copy failed';
    }
    copyTimer = setTimeout(() => { copyButton.textContent = 'Copy'; }, 1600);
  });

  refreshMinecraft();
  loadDiscord();
  setInterval(() => {
    if (!document.hidden) refreshMinecraft();
  }, 60000);
})();
