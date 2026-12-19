const stockUrl = '/shops/stock.json';
const previewUrl = '/shops/preview.json';
const icons = 'https://raw.githubusercontent.com/Owen1212055/mc-assets/main/item-assets/';
const fallbackIcon = '/assets/allium-flower.png';
const search = document.querySelector('#shop-search');
const sort = document.querySelector('#shop-sort');
const stockOnly = document.querySelector('#stock-only');
const status = document.querySelector('#shop-status');
const body = document.querySelector('#shop-rows');
const number = new Intl.NumberFormat('en-US');
const suggestions = document.querySelector('#shop-suggestions');
const searchIcon = document.querySelector('#shop-search-icon');
let matches = [];
let activeSuggestion = -1;
let selectedItem = null;
let listings = [];
let direction = 1;
const sortHeaders = document.querySelectorAll('[data-sort]');
let preview = false;
let available = false;

async function getListings(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Stock feed unavailable');
  const data = await response.json();
  if (!Array.isArray(data.listings) || !data.listings.every(validListing)) {
    throw new Error('Invalid stock feed');
  }
  return data.listings;
}

function validListing(row) {
  return row && typeof row.itemId === 'string' && /^(minecraft:)?[a-z0-9_]+$/.test(row.itemId)
    && typeof row.item === 'string' && typeof row.shop === 'string'
    && Number.isSafeInteger(row.saleQuantity) && row.saleQuantity > 0
    && Number.isSafeInteger(row.diamonds) && row.diamonds > 0
    && (row.stock === null || (Number.isSafeInteger(row.stock) && row.stock >= 0));
}

function append(parent, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function httpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function stockAge(checkedAt) {
  const timestamp = Date.parse(checkedAt);
  if (!Number.isFinite(timestamp)) return 'Check time unavailable';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'Checked just now';
  return minutes < 60 ? `Checked ${minutes}m ago` : `Checked ${Math.floor(minutes / 60)}h ago`;
}

function addPriceIcon(parent, itemId, label) {
  const image = append(parent, 'img', undefined, 'shop-price-icon');
  image.alt = label;
  image.title = label;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    const fallback = document.createElement('span');
    fallback.textContent = label;
    image.replaceWith(fallback);
  }, { once: true });
  image.src = icons + itemId.replace(/^minecraft:/, '').toUpperCase() + '.png';
}

function addRow(row) {
  const tr = append(body, 'tr');
  const heading = append(tr, 'th');
  heading.scope = 'row';
  const item = append(heading, 'div', undefined, 'shop-item');
  const image = append(item, 'img', undefined, 'shop-icon');
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => { image.src = fallbackIcon; }, { once: true });
  image.src = icons + row.itemId.replace(/^minecraft:/, '').toUpperCase() + '.png';
  append(item, 'span', row.item);

  const stock = append(tr, 'td');
  const count = append(stock, 'span', undefined, 'shop-stock');
  addPriceIcon(count, row.itemId, '');
  append(count, 'strong', row.stock === null ? 'Unknown' : number.format(row.stock));
  const bundles = row.stock === null ? null : Math.floor(row.stock / row.saleQuantity);
  if (bundles === 0) append(stock, 'small', row.stock === 0 ? 'Sold out' : 'Below sale qty', 'shop-meta shop-empty');
  append(stock, 'small', preview ? 'Example stock' : stockAge(row.checkedAt), 'shop-meta');

  const shop = append(tr, 'td', row.shop);
  const location = row.location;
  if (location && [location.x, location.y, location.z].every(Number.isSafeInteger)) {
    const dimension = typeof location.dimension === 'string' ? location.dimension + ' · ' : '';
    append(shop, 'small', `${dimension}X ${location.x}  Y ${location.y}  Z ${location.z}`, 'shop-meta');
  }
  const map = httpsUrl(row.mapUrl);
  if (map) {
    const link = append(shop, 'a', 'View on map', 'shop-meta shop-map');
    link.href = map;
  }
  const owner = append(tr, 'td');
  append(owner, 'span', row.owner || '—', 'shop-owner');
  const price = append(append(tr, 'td'), 'span', undefined, 'shop-price');
  append(price, 'strong', number.format(row.diamonds));
  addPriceIcon(price, 'diamond', 'diamonds');
  append(price, 'span', '/', 'shop-price-divider');
  append(price, 'strong', number.format(row.saleQuantity));
  addPriceIcon(price, row.itemId, row.item);
}

function closeSuggestions() {
  suggestions.hidden = true;
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
  activeSuggestion = -1;
}

function setActiveSuggestion(index) {
  activeSuggestion = index;
  for (const [i, option] of Array.from(suggestions.children).entries()) {
    option.setAttribute('aria-selected', String(i === index));
  }
  const option = suggestions.children[index];
  search.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

function chooseItem(item) {
  selectedItem = item;
  search.value = item.item;
  searchIcon.replaceChildren();
  addPriceIcon(searchIcon, item.itemId, '');
  searchIcon.parentElement.classList.add('has-item');
  closeSuggestions();
  render();
}

function updateSuggestions() {
  closeSuggestions();
  suggestions.replaceChildren();
  const query = search.value.trim().toLocaleLowerCase();
  if (!query || selectedItem || document.activeElement !== search) return;
  const unique = new Map();
  for (const row of listings) {
    const name = row.item.toLocaleLowerCase();
    if (name.includes(query)) unique.set(row.itemId + ':' + name, row);
  }
  matches = Array.from(unique.values()).sort((a, b) =>
    Number(b.item.toLocaleLowerCase().startsWith(query)) - Number(a.item.toLocaleLowerCase().startsWith(query))
    || a.item.localeCompare(b.item)).slice(0, 8);
  for (const [index, item] of matches.entries()) {
    const option = append(suggestions, 'li', undefined, 'shop-suggestion');
    option.id = 'shop-suggestion-' + index;
    option.role = 'option';
    option.setAttribute('aria-selected', 'false');
    addPriceIcon(option, item.itemId, '');
    append(option, 'span', item.item);
    option.addEventListener('pointerdown', event => event.preventDefault());
    option.addEventListener('click', () => chooseItem(item));
  }
  if (matches.length) {
    suggestions.hidden = false;
    search.setAttribute('aria-expanded', 'true');
  }
}

function render() {
  body.replaceChildren();
  const query = search.value.trim().toLocaleLowerCase();
  const visible = listings.filter(row => {
    const matches = `${row.item} ${row.shop} ${row.owner ?? ''}`.toLocaleLowerCase().includes(query);
    const exactItem = !selectedItem || (row.itemId === selectedItem.itemId && row.item === selectedItem.item);
    return matches && exactItem && (!stockOnly.checked || (row.stock !== null && row.stock >= row.saleQuantity));
  });
  const key = sort.value;
  visible.sort((a, b) => {
    let difference;
    if (key === 'price') difference = a.diamonds / a.saleQuantity - b.diamonds / b.saleQuantity;
    else if (key === 'stock') {
      if ((a.stock === null) !== (b.stock === null)) return a.stock === null ? 1 : -1;
      difference = (a.stock ?? 0) - (b.stock ?? 0);
    } else {
      difference = String(a[key] ?? '').localeCompare(String(b[key] ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    return direction * difference || a.item.localeCompare(b.item) || a.shop.localeCompare(b.shop);
  });
  for (const button of sortHeaders) {
    const active = button.dataset.sort === key;
    const column = button.closest('th');
    if (active) column.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending');
    else column.removeAttribute('aria-sort');
    button.querySelector('.sort-arrow').textContent = active ? (direction === 1 ? ' ↑' : ' ↓') : '';
  }
  status.dataset.preview = String(preview);
  status.textContent = available
    ? `${preview ? 'Preview · Sample listings · ' : ''}${visible.length} of ${listings.length} listings`
    : 'Shop stock is temporarily unavailable.';
  if (visible.length) {
    visible.forEach(addRow);
  } else {
    const message = append(append(body, 'tr'), 'td',
      !available ? 'Could not load shop listings.' : listings.length ? 'No listings match your filters.' : 'No shops have listed items yet.',
      'shop-message');
    message.colSpan = 5;
  }
}

function renderMarketPrices() {
  const panel = document.querySelector('#market-prices');
  if (!panel) return;
  panel.replaceChildren();
  const items = [
    ['firework_rocket_flight_3', 'Flight 3 Rockets', 64, 'firework_rocket'],
    ['mending', 'Mending Books', 1, 'enchanted_book'],
    ['iron_ingot', 'Iron Ingots', 64, 'iron_ingot']
  ];
  const formatPrice = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });
  for (const [key, label, quantity, material] of items) {
    const card = append(panel, 'div', undefined, 'market-price-card');
    const title = append(card, 'div', undefined, 'market-price-title');
    addPriceIcon(title, material, '');
    append(title, 'strong', label);
    const offers = listings.filter(row => row.itemId.replace(/^minecraft:/, '') === material
      && (key === 'iron_ingot' || row.marketKey === key)
      && row.stock !== null && row.stock >= row.saleQuantity);
    if (!offers.length) {
      append(card, 'small', available ? 'No in-stock offers' : 'Price unavailable', 'shop-meta');
      continue;
    }
    const average = offers.reduce((sum, row) => sum + row.diamonds / row.saleQuantity, 0) / offers.length * quantity;
    const price = append(card, 'div', undefined, 'market-price-title');
    append(price, 'strong', formatPrice.format(average));
    addPriceIcon(price, 'diamond', 'diamonds');
    append(price, 'span', quantity === 1 ? '/ book' : '/ 64 items');
    append(card, 'small', `${preview ? 'Sample average' : 'Average asking price'} · ${offers.length} ${offers.length === 1 ? 'offer' : 'offers'}`, 'shop-meta');
  }
}

async function loadStock() {
  try {
    const live = await getListings(stockUrl);
    preview = live === null;
    listings = live ?? await getListings(previewUrl) ?? [];
    available = true;
  } catch {
    preview = false;
    listings = [];
    available = false;
  }
  render();
  renderMarketPrices();
  updateSuggestions();
}

search.addEventListener('input', () => {
  selectedItem = null;
  searchIcon.replaceChildren();
  searchIcon.parentElement.classList.remove('has-item');
  render();
  updateSuggestions();
});
search.addEventListener('focus', updateSuggestions);
search.addEventListener('blur', closeSuggestions);
search.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !suggestions.hidden) {
    event.preventDefault();
    closeSuggestions();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (suggestions.hidden) updateSuggestions();
    if (suggestions.hidden) return;
    event.preventDefault();
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = activeSuggestion < 0 && step < 0 ? matches.length - 1 : activeSuggestion + step;
    setActiveSuggestion((next + matches.length) % matches.length);
  } else if (event.key === 'Enter' && !suggestions.hidden && activeSuggestion >= 0) {
    event.preventDefault();
    chooseItem(matches[activeSuggestion]);
  }
});
sort.addEventListener('change', () => {
  direction = sort.value === 'stock' ? -1 : 1;
  render();
});
for (const button of sortHeaders) {
  button.addEventListener('click', () => {
    const key = button.dataset.sort;
    direction = sort.value === key ? -direction : key === 'stock' ? -1 : 1;
    sort.value = key;
    render();
  });
}
stockOnly.addEventListener('change', render);
loadStock();
setInterval(loadStock, 300000);
