(() => {
  const main = document.querySelector('main');
  if (!main) return;
  const panel = document.createElement('template');
  panel.innerHTML = `<aside class="home-sidebar" aria-label="Live server and Discord">
      <section class="home-side-section" aria-labelledby="server-heading">
        <div class="home-side-heading">
          <span class="home-icon home-pixel-icon" aria-hidden="true"><img src="/assets/nav-icons/server.png" alt="" width="40" height="40"></span>
          <div><h2 id="server-heading">Allium Season 14</h2><span class="home-server-state" role="status"><i class="status-dot unknown" id="serverDot" aria-hidden="true"></i><span id="serverState">Checking…</span></span></div>
        </div>
        <small class="home-version" id="serverVersion">Minecraft Java Edition</small>
        <div class="home-address"><code>play.alliummc.online</code><button type="button" data-copy-address aria-label="Copy server address">Copy</button></div>
        <span id="copyFeedback" class="home-sr-only" role="status"></span>
      </section>
      <section class="home-side-section" aria-labelledby="online-heading">
        <div class="home-online-title"><h2 id="online-heading">Online now</h2><span id="onlineCount" class="home-player-count" aria-live="polite">—</span></div>
        <div id="playerHeads" class="home-player-list"><p>Checking player list…</p></div>
        <a class="home-side-link" href="/players/">Players &amp; towns <span aria-hidden="true">↗</span></a>
      </section>
      <section class="home-side-section" aria-labelledby="discord-heading">
        <div class="home-side-heading">
          <span class="home-icon home-icon-violet home-pixel-icon"><img src="/assets/discord-icon.png" alt="" width="22" height="22"></span>
          <div><h2 id="discord-heading">Allium Discord</h2></div>
        </div>
        <dl class="home-discord-counts" aria-label="Discord member counts">
          <div><dt>Online</dt><dd id="discordOnline">—</dd></div>
          <div><dt>Total members</dt><dd id="discordTotal">—</dd></div>
        </dl>
        <a class="home-side-link" href="https://discord.gg/eySfvMJ">Join Discord <span aria-hidden="true">↗</span></a>
      </section>
    </aside>`;
  if (main.matches('[data-homepage]')) {
    main.querySelector('.home-hero').after(panel.content);
  } else {
    const layout = document.createElement('div');
    layout.className = 'wrap sitewide-panel-layout';
    main.before(layout);
    layout.append(main, panel.content);
  }
  const serverAddress = 'play.alliummc.online';
  const heads = document.getElementById('playerHeads');
  const count = document.getElementById('onlineCount');
  const serverState = document.getElementById('serverState');
  const serverDot = document.getElementById('serverDot');
  const serverVersion = document.getElementById('serverVersion');
  const discordOnline = document.getElementById('discordOnline');
  const discordTotal = document.getElementById('discordTotal');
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
    const capacity = Number.isInteger(players?.max) && players.max > 0 ? players.max : null;
    const sample = Array.isArray(players?.list) ? players.list : [];
    const uniquePlayers = new Map();
    for (const player of sample) {
      const name = player.name_clean || player.name_raw;
      if (/^[A-Za-z0-9_]{1,16}$/.test(name ?? '')) uniquePlayers.set(name.toLowerCase(), player);
    }
    const shown = [...uniquePlayers.values()].slice(0, Math.min(online, 50));
    count.textContent = capacity === null ? String(online) : online + ' / ' + capacity;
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
        discordOnline.textContent = invite.approximate_presence_count.toLocaleString();
      }
      if (typeof invite.approximate_member_count === 'number') {
        discordTotal.textContent = invite.approximate_member_count.toLocaleString();
      }
    } catch {
      // The invite link stays usable without a presence count.
    }
  }

  async function loadWorldStats() {
    const status = document.getElementById('liveWorldStatus');
    if (!status) return;
    try {
      const stock = await getJson('/shops/stock.json');
      if (!Array.isArray(stock.listings)) throw new Error('Invalid stock data');
      const stockedShops = new Set();
      for (const listing of stock.listings) {
        if (Number.isSafeInteger(listing.stock) && Number.isSafeInteger(listing.saleQuantity)
            && listing.saleQuantity > 0 && listing.stock >= listing.saleQuantity && listing.shop) {
          stockedShops.add(listing.shopId || JSON.stringify([listing.owner ?? '', listing.shop]));
        }
      }
      const playMinutes = Array.isArray(stock.players) && stock.players.every(player =>
        Number.isSafeInteger(player.playMinutes) && player.playMinutes >= 0)
        ? stock.players.reduce((sum, player) => sum + player.playMinutes, 0) : null;
      const values = {
        liveTownCount: Array.isArray(stock.towns) ? stock.towns.length : null,
        livePlaytime: playMinutes === null ? null : Math.floor(playMinutes / 60),
        liveShopCount: stockedShops.size,
        liveItemsSold: Number.isSafeInteger(stock.sales?.itemsSold) && stock.sales.itemsSold >= 0
          ? stock.sales.itemsSold : null,
      };
      for (const [id, value] of Object.entries(values)) {
        if (value !== null) document.getElementById(id).textContent = value.toLocaleString();
      }
      status.textContent = '';
      status.hidden = true;
    } catch {
      status.textContent = 'Server stats are temporarily unavailable.';
    }
  }

  for (const copyButton of document.querySelectorAll('[data-copy-address]')) {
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
  }

  refreshMinecraft();
  loadDiscord();
  loadWorldStats();
  setInterval(() => {
    if (!document.hidden) refreshMinecraft();
  }, 60000);
})();
