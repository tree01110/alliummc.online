(() => {
  const body = document.querySelector('#rosterTable tbody');
  if (!body) return;
  const status = document.getElementById('rosterCount');
  const filter = document.getElementById('rosterSearch');
  const sort = document.getElementById('rosterSort');
  const directory = document.getElementById('townList');
  const number = new Intl.NumberFormat();
  const text = (element, value) => { element.textContent = value; return element; };

  function duration(minutes) {
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes / 60) % 24;
    return days ? days + 'd ' + hours + 'h' : hours ? hours + 'h ' + minutes % 60 + 'm' : minutes + 'm';
  }

  fetch('/shops/stock.json', { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error('Roster unavailable');
    return response.json();
  }).then(data => {
    if (!Array.isArray(data.players)) {
      status.textContent = 'Waiting for the Minecraft server to publish its player roster.';
      return;
    }
    const towns = new Map();
    for (const town of Array.isArray(data.towns) ? data.towns : []) {
      if (!Array.isArray(town.members) || town.members.length < 3) continue;
      towns.set(town.name, town);
      const card = document.createElement('li');
      const heading = text(document.createElement('strong'), town.name);
      const colors = Array.isArray(town.colors) ? town.colors.filter(color => /^#[0-9a-f]{6}$/i.test(color)) : [];
      if (colors.length === 1) heading.style.color = colors[0];
      if (colors.length === 2 || colors.length === 3) {
        heading.style.backgroundImage = 'linear-gradient(90deg, ' + colors.join(', ') + ')';
        heading.style.backgroundClip = 'text';
        heading.style.color = 'transparent';
      }
      card.append(heading, text(document.createElement('span'), number.format(town.members.length) + ' members'),
        text(document.createElement('p'), town.members.map(member => member.name).join(', ')));
      directory.append(card);
    }
    if (!towns.size) directory.append(text(document.createElement('li'), 'No public towns yet.'));

    function render() {
      const query = filter.value.trim().toLowerCase();
      const field = sort.value;
      const rows = data.players.filter(player => player.name.toLowerCase().includes(query)
        || (towns.has(player.town) && player.town.toLowerCase().includes(query)));
      rows.sort((a, b) => (field === 'name' ? 0 : b[field] - a[field]) || a.name.localeCompare(b.name));
      body.replaceChildren(...rows.map(player => {
        const row = document.createElement('tr');
        const identity = document.createElement('th');
        identity.scope = 'row';
        const head = document.createElement('img');
        head.alt = '';
        head.width = head.height = 24;
        head.loading = 'lazy';
        head.src = 'https://api.mcskin.me/head/' + encodeURIComponent(player.uuid) + '?size=32';
        head.addEventListener('error', () => head.remove(), { once: true });
        identity.append(head, player.name);
        row.append(identity, text(document.createElement('td'), towns.has(player.town) ? player.town : '—'),
          text(document.createElement('td'), duration(player.playMinutes)),
          text(document.createElement('td'), number.format(player.mobKills)),
          text(document.createElement('td'), number.format(player.deaths)));
        return row;
      }));
      status.textContent = number.format(rows.length) + ' of ' + number.format(data.players.length) + ' players';
    }
    filter.addEventListener('input', render);
    sort.addEventListener('change', render);
    render();
  }).catch(() => { status.textContent = 'The server roster is temporarily unavailable.'; });
})();
