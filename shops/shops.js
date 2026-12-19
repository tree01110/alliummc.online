const stockUrl = '/shops/stock.json';
const previewUrl = '/shops/preview.json';
const icons = 'https://raw.githubusercontent.com/Owen1212055/mc-assets/main/item-assets/';
const fallbackIcon = '/assets/allium-flower.png';
const search = document.querySelector('#shop-search');
const sort = document.querySelector('#shop-sort');
const stockOnly = document.querySelector('#stock-only');
const status = document.querySelector('#shop-status');
const grid = document.querySelector('#shop-grid');
const list = document.querySelector('#shop-list');
const viewButtons = document.querySelectorAll('[data-view]');
let view = 'grid';
try {
  if (localStorage.getItem('allium-shops-view') === 'list') view = 'list';
} catch { /* The view still works when browser storage is unavailable. */ }

function selectView(next) {
  view = next;
  grid.hidden = view !== 'grid';
  list.hidden = view !== 'list';
  for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.view === view));
}
for (const button of viewButtons) {
  button.addEventListener('click', () => {
    selectView(button.dataset.view);
    try { localStorage.setItem('allium-shops-view', view); } catch {}
    render();
  });
}
selectView(view);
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

async function getStock(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Stock feed unavailable');
  const data = await response.json();
  if (!Array.isArray(data.listings) || !data.listings.every(validListing)) {
    throw new Error('Invalid stock feed');
  }
  return data;
}

function validListing(row) {
  return row && typeof row.itemId === 'string' && /^(minecraft:)?[a-z0-9_]+$/.test(row.itemId)
    && typeof row.item === 'string' && typeof row.shop === 'string'
    && Number.isSafeInteger(row.saleQuantity) && row.saleQuantity > 0
    && Number.isSafeInteger(row.diamonds) && row.diamonds > 0
    && (row.stock === null || (Number.isSafeInteger(row.stock) && row.stock >= 0));
}

function ownerFace(parent, name) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{1,16}$/.test(name)) return;
  const face = document.createElement('img');
  face.className = 'shop-owner-face';
  face.alt = '';
  face.width = 16;
  face.height = 16;
  face.loading = 'lazy';
  face.addEventListener('error', () => face.remove(), { once: true });
  face.src = 'https://mc-heads.net/avatar/' + encodeURIComponent(name) + '/32';
  parent.append(face);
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

function comparableItem(row) {
  const material = row.itemId.replace(/^minecraft:/, '');
  const variant = row.variantKey || row.marketKey;
  if (!variant && ['enchanted_book', 'firework_rocket'].includes(material)) return null;
  return JSON.stringify([material, variant ?? row.item]);
}

function seller(row) {
  return typeof row.owner === 'string' ? row.owner.trim().toLowerCase() || null : null;
}

function priceBadges() {
  const groups = new Map();
  for (const row of listings) {
    const key = comparableItem(row);
    const owner = seller(row);
    if (!key || !owner || row.stock === null || row.stock < row.saleQuantity) continue;
    if (!groups.has(key)) groups.set(key, new Map());
    const offers = groups.get(key);
    const unit = row.diamonds / row.saleQuantity;
    offers.set(owner, Math.min(offers.get(owner) ?? Infinity, unit));
  }
  const badges = new Map();
  for (const row of listings) {
    const owner = seller(row);
    const offers = groups.get(comparableItem(row));
    if (!owner || !offers || row.stock === null || row.stock < row.saleQuantity) continue;
    const peers = Array.from(offers).filter(([name]) => name !== owner)
      .map(([, unit]) => unit).sort((a, b) => a - b);
    if (!peers.length) continue;
    const middle = Math.floor(peers.length / 2);
    const benchmark = peers.length % 2 ? peers[middle] : (peers[middle - 1] + peers[middle]) / 2;
    const unit = row.diamonds / row.saleQuantity;
    if (unit >= benchmark * 1.2) badges.set(row, 'overpriced');
    else if (unit <= benchmark * 0.8) badges.set(row, 'underpriced');
  }
  return badges;
}

function stockText(row) {
  if (row.stock === null) return 'Unknown';
  return (row.stockPartial ? '≥' : '') + number.format(row.stock);
}

function addChestLocations(details, row) {
  if (!Array.isArray(row.stockLocations) || row.stockLocations.length < 2) return;
  for (const [i, chest] of row.stockLocations.entries()) {
    if (!chest) continue;
    const line = append(details, 'div');
    const url = httpsUrl(chest.mapUrl);
    const title = 'Chest ' + (i + 1);
    if (url) append(line, 'a', title, 'shop-map').href = url;
    else append(line, 'span', title);
    append(line, 'span', ' · ' + (chest.stock === null ? 'Stock unknown' : number.format(chest.stock) + ' items'));
  }
}

function addRow(row, badge) {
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
  append(count, 'strong', stockText(row));
  const bundles = row.stock === null ? null : Math.floor(row.stock / row.saleQuantity);
  if (bundles === 0 && !row.stockPartial) append(stock, 'small', row.stock === 0 ? 'Sold out' : 'Below sale qty', 'shop-meta shop-empty');
  append(stock, 'small', preview ? 'Example stock' : stockAge(row.checkedAt), 'shop-meta');

  const shop = append(tr, 'td', row.shop);
  const map = httpsUrl(row.mapUrl) ?? (preview ? '/map/' : null);
  if (map) {
    const link = append(shop, 'a', 'View on map', 'shop-meta shop-map');
    link.href = map;
    if (preview && !row.mapUrl) link.title = 'Example listing · Opens the Allium map';
  }
  if (Array.isArray(row.stockLocations) && row.stockLocations.length > 1) {
    const details = append(shop, 'details', undefined, 'shop-meta');
    append(details, 'summary', row.stockLocations.length + ' stock chests');
    addChestLocations(details, row);
  }
  const owner = append(tr, 'td');
  const ownerBadge = append(owner, 'span', null, 'shop-owner');
  ownerFace(ownerBadge, row.owner);
  ownerBadge.append(row.owner || '—');
  addPrice(append(tr, 'td'), row, badge);
}

function addPrice(parent, row, badge) {
  const price = append(parent, 'span', undefined, 'shop-price');
  append(price, 'strong', number.format(row.diamonds));
  addPriceIcon(price, 'diamond', 'diamonds');
  append(price, 'span', '/', 'shop-price-divider');
  append(price, 'strong', number.format(row.saleQuantity));
  addPriceIcon(price, row.itemId, row.item);
  if (badge) {
    const label = append(price.parentElement, 'small', badge.toUpperCase(), 'shop-price-badge ' + badge);
    label.title = 'At least 20% different from the median price per item among other sellers with stock';
  }
}

function addCard(row, badge) {
  const card = append(grid, 'article', undefined, 'shop-card');
  const art = append(card, 'div', undefined, 'shop-card-art');
  const image = append(art, 'img', undefined, 'shop-card-icon');
  image.alt = '';
  image.loading = 'lazy';
  image.addEventListener('error', () => { image.src = fallbackIcon; }, { once: true });
  image.src = icons + row.itemId.replace(/^minecraft:/, '').toUpperCase() + '.png';

  const available = row.stock !== null && row.stock >= row.saleQuantity;
  const availability = row.stock === null ? 'Stock unknown' : row.stockPartial ? stockText(row) + ' checked' : row.stock === 0 ? 'Sold out'
    : !available ? 'Below sale qty' : number.format(row.stock) + ' in stock';
  const stock = append(art, 'span', availability, 'shop-stock-pill ' + (available ? 'in-stock' : 'limited-stock'));
  stock.title = preview ? 'Example stock' : stockAge(row.checkedAt);

  const content = append(card, 'div', undefined, 'shop-card-content');
  append(content, 'h2', row.item);
  const price = append(content, 'div', undefined, 'shop-card-price');
  addPrice(price, row, badge);

  const details = append(content, 'details', undefined, 'shop-card-details');
  append(details, 'summary', 'Stock details');
  append(details, 'p', 'Total stock: ' + stockText(row));
  append(details, 'p', 'Items per purchase: ' + number.format(row.saleQuantity));
  append(details, 'p', preview ? 'Example stock' : stockAge(row.checkedAt));
  addChestLocations(details, row);

  const footer = append(content, 'div', undefined, 'shop-card-footer');
  append(footer, 'strong', row.shop);
  const ownerLine = append(footer, 'span', null, 'shop-meta shop-card-owner');
  ownerFace(ownerLine, row.owner);
  append(ownerLine, 'span', row.owner ? 'Owned by ' + row.owner : 'Owner unavailable');
  const map = httpsUrl(row.mapUrl) ?? (preview ? '/map/' : null);
  if (map) {
    const link = append(footer, 'a', 'View on map', 'shop-meta shop-map');
    link.href = map;
    if (preview && !row.mapUrl) link.title = 'Example listing · Opens the Allium map';
  }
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
  grid.replaceChildren();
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
    const legacyBadges = listings.some(row => !Object.hasOwn(row, 'priceBadge')) ? priceBadges() : null;
    for (const row of visible) {
      const badge = Object.hasOwn(row, 'priceBadge') ? row.priceBadge : legacyBadges?.get(row);
      const show = view === 'grid' ? addCard : addRow;
      show(row, badge === 'overpriced' || badge === 'underpriced' ? badge : null);
    }
  } else {
    const message = !available ? 'Could not load shop listings.' : listings.length
      ? 'No listings match your filters.' : 'No shops have listed items yet.';
    if (view === 'grid') append(grid, 'p', message, 'shop-grid-empty');
    else append(append(body, 'tr'), 'td', message, 'shop-message').colSpan = 5;
  }
}

function showMarketStats(data) {
  const sales = available && !preview ? data?.sales : null;
  const total = Number.isSafeInteger(sales?.itemsSold) && sales.itemsSold >= 0 ? sales.itemsSold : null;
  const top = sales?.topSeller;
  const hasLeader = total !== null && typeof top?.name === 'string' && top.name.trim() &&
    Number.isSafeInteger(top.itemsSold) && top.itemsSold > 0 && top.itemsSold <= total;
  const active = new Set();
  if (available && !preview) {
    for (const row of listings) {
      if (row.stock === null || row.stock < row.saleQuantity) continue;
      active.add(row.shopId || JSON.stringify([row.owner ?? '', row.shop]));
    }
  }
  const byId = id => document.getElementById(id);
  byId('market-top-seller').textContent = hasLeader ? top.name : '—';
  byId('market-top-note').textContent = hasLeader ? number.format(top.itemsSold) + ' items sold'
    : total === null ? 'Sales tracking pending' : total === 0 ? 'No sales yet' : 'No seller data';
  byId('market-items-sold').textContent = total === null ? '—' : number.format(total);
  byId('market-sold-note').textContent = total === null ? 'Sales tracking pending' : 'This season';
  byId('market-active').textContent = available && !preview ? number.format(active.size) : '—';
}

async function loadStock() {
  let data = null;
  try {
    const live = await getStock(stockUrl);
    preview = live === null;
    data = live ?? await getStock(previewUrl);
    listings = data?.listings ?? [];
    available = true;
  } catch {
    preview = false;
    listings = [];
    available = false;
  }
  showMarketStats(data);
  render();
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
