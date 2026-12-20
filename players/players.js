(() => {
  const grid = document.getElementById('rosterGrid');
  if (!grid) return;
  const playerStatus = document.getElementById('rosterCount');
  const townStatus = document.getElementById('townStatus');
  const filter = document.getElementById('rosterSearch');
  const sort = document.getElementById('rosterSort');
  const directory = document.getElementById('townList');
  const number = new Intl.NumberFormat();
  const text = (element, value, className) => {
    element.textContent = value;
    if (className) element.className = className;
    return element;
  };

  function duration(minutes) {
    if (!Number.isFinite(minutes)) return '—';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    return days ? days + 'd ' + hours + 'h' : hours ? hours + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  }

  function styleTownName(element, town) {
    const colors = Array.isArray(town.colors) ? town.colors.filter(color => /^#[0-9a-f]{6}$/i.test(color)) : [];
    if (colors.length === 1) element.style.color = colors[0];
    if (colors.length === 2 || colors.length === 3) {
      element.style.backgroundImage = 'linear-gradient(90deg, ' + colors.join(', ') + ')';
      element.style.backgroundClip = 'text';
      element.style.color = 'transparent';
    }
  }

  function renderTowns(data) {
    const towns = new Map();
    if (Array.isArray(data.towns)) {
      for (const town of data.towns) {
        if (!town || typeof town.name !== 'string' || !Array.isArray(town.members) || town.members.length < 3) continue;
        towns.set(town.name, town);
        const card = document.createElement('li');
        const heading = text(document.createElement('strong'), town.name);
        styleTownName(heading, town);
        card.append(heading, text(document.createElement('span'), number.format(town.members.length) + ' members'),
          text(document.createElement('p'), town.members.map(member => member.name).join(', ')));
        directory.append(card);
      }
    }
    townStatus.textContent = !Array.isArray(data.towns) ? 'Waiting for the server to publish towns.'
      : towns.size === 0 ? 'No public towns yet. Towns appear here once they reach 3 members.' : '';
    townStatus.hidden = townStatus.textContent === '';
    return towns;
  }

  function playerCard(player, towns, index) {
    const card = document.createElement('li');
    card.className = 'player-card';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'player-card-main';
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', 'player-stats-' + index);
    const head = document.createElement('img');
    head.alt = '';
    head.width = head.height = 40;
    head.loading = 'lazy';
    head.src = 'https://mc-heads.net/avatar/' + encodeURIComponent(player.uuid || player.name) + '/64';
    head.addEventListener('error', () => { head.src = '/assets/allium-flower.png'; }, { once: true });
    const identity = document.createElement('span');
    identity.className = 'player-card-identity';
    const town = towns.get(player.town);
    const townLabel = text(document.createElement('span'), town ? town.name : 'No public town', 'player-card-town');
    if (town) styleTownName(townLabel, town);
    identity.append(text(document.createElement('strong'), player.name, 'player-card-name'), townLabel,
      text(document.createElement('span'), duration(player.playMinutes), 'player-card-time'));
    trigger.append(head, identity);

    const stats = document.createElement('dl');
    stats.id = 'player-stats-' + index;
    stats.className = 'player-card-stats';
    for (const [label, value] of [['Mob kills', player.mobKills], ['Deaths', player.deaths]]) {
      stats.append(text(document.createElement('dt'), label),
        text(document.createElement('dd'), Number.isFinite(value) ? number.format(value) : '—'));
    }
    trigger.addEventListener('click', () => {
      const expanded = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', String(!expanded));
    });
    trigger.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        trigger.setAttribute('aria-expanded', 'false');
        trigger.blur();
      }
    });
    card.append(trigger, stats);
    return card;
  }

  fetch('/shops/stock.json', { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error('Roster unavailable');
    return response.json();
  }).then(data => {
    const towns = renderTowns(data);
    if (!Array.isArray(data.players)) {
      playerStatus.textContent = 'Waiting for the Minecraft server to publish its player roster.';
      return;
    }
    const players = data.players.filter(player => player && typeof player.name === 'string');
    function render() {
      const query = filter.value.trim().toLowerCase();
      const field = sort.value;
      const rows = players.filter(player => player.name.toLowerCase().includes(query)
        || (towns.has(player.town) && player.town.toLowerCase().includes(query)));
      rows.sort((a, b) => (field === 'name' ? 0 : (b[field] || 0) - (a[field] || 0)) || a.name.localeCompare(b.name));
      grid.replaceChildren(...rows.map((player, i) => playerCard(player, towns, i)));
      playerStatus.textContent = rows.length || !query
        ? number.format(rows.length) + ' of ' + number.format(players.length) + ' players' : 'No matching players.';
    }
    filter.addEventListener('input', render);
    sort.addEventListener('change', render);
    render();
  }).catch(() => {
    playerStatus.textContent = 'The server roster is temporarily unavailable.';
    townStatus.textContent = 'The town directory is temporarily unavailable.';
    townStatus.hidden = false;
  });
})();
