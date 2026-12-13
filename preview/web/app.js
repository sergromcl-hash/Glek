import { showPoints } from './chart.js?v=3';

const $ = selector => document.querySelector(selector);
const asset = $('#asset'), from = $('#from'), to = $('#to'), status = $('#status');
const historyFor = new Map();
let assets = [], revision = 0;

async function get(path) {
  const response = await fetch('/api/v1/assets' + path);
  if (!response.ok) throw Error(response.status);
  return response.json();
}

function expand(value, end) {
  if (!value) return '';
  if (/^\d{4}$/.test(value)) value += end ? '-12-31' : '-01-01';
  const date = new Date(value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith('0000') &&
    Number.isFinite(+date) && date.toISOString().startsWith(value) ? value : null;
}

function message(text) {
  $('.metrics').hidden = $('#chart').hidden = $('footer').hidden = true;
  status.textContent = text;
}

async function render() {
  const key = ++revision;
  const [route, query] = location.hash.slice(1).split('?');
  const id = route?.startsWith('/assets/') ? route.slice(8) : 'gold';
  const item = assets.find(a => a.id === id);
  asset.value = item?.id ?? '';
  const params = new URLSearchParams(query);
  const start = expand(params.get('from'), false), end = expand(params.get('to'), true);
  from.value = start ?? '';
  to.value = end ?? '';
  from.disabled = to.disabled = !item;
  if (!item) return message('Актив не найден. Выберите другой.');
  const full = !params.has('from') && !params.has('to');
  if (full) {
    from.value = item.coverage.from;
    to.value = item.coverage.to;
  }
  if (start === null || end === null || !from.value || !to.value || from.value > to.value)
    return message('Проверьте даты. Начало периода должно быть не позже конца.');
  try {
    if (!historyFor.has(id)) {
      message('Загружаем данные…');
      historyFor.set(id, get('/' + id + '/history').catch(error => {
        historyFor.delete(id);
        throw error;
      }));
    }
    const data = await historyFor.get(id);
    if (key !== revision) return;
    const points = data.points.filter(p => p.date >= from.value && p.date <= to.value);
    const count = points.length, last = points.at(-1);
    const pct = count > 1 ? (last.price / points[0].price - 1) * 100 : null;
    document.title = item.name + ' · Glek';
    $('.metrics').hidden = !count;
    if (count) {
      const month = p => new Date(p.date).toLocaleDateString('ru-RU',
        {month:'short',year:'numeric',timeZone:'UTC'}).replace(/ г\.$/, '');
      $('#latest').textContent = last.price.toLocaleString('ru-RU', {maximumFractionDigits:6}) + ' USD';
      $('#month').textContent = 'Средняя за ' + month(last);
      $('#change').textContent = pct === null ? '—' : pct.toLocaleString('ru-RU',
        {signDisplay:'exceptZero', minimumFractionDigits:2, maximumFractionDigits:2}) + ' %';
      $('#change').className = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
      $('#interval').textContent = count > 1 ? month(points[0]) + ' – ' + month(last) : 'Нужны две точки';
    }
    status.textContent = !count ? 'За выбранный период данных нет. Измените даты.'
      : count === 1 ? 'Одна точка за период' : 'Средние цены за месяц · ' + count + ' мес.';
    $('#unit').textContent = 'USD за ' + (data.unit === 'тройская унция' ? 'тройскую унцию' : 'метрическую тонну') +
      ' · Первое число обозначает месяц';
    $('#source').textContent = data.source.name;
    $('#source').href = data.source.url;
    $('footer').hidden = false;
    $('#chart').hidden = !count;
    if (count) showPoints(points);
  } catch {
    if (key === revision) message('Нет связи с источником. Обновите страницу.');
  }
}

function navigate(event) {
  if (!from.value || !to.value || !from.validity.valid || !to.validity.valid ||
      !expand(from.value) || !expand(to.value) || from.value > to.value) {
    if (event.target !== asset) {
      revision++;
      return message('Проверьте даты. Начало периода должно быть не позже конца.');
    }
  }
  const old = assets.find(a => a.id === location.hash.slice(1).split('?')[0].slice(8)) ??
    assets.find(a => a.id === 'gold');
  const reset = event.target === asset && (from.value > to.value || !from.value || !to.value ||
    (old?.coverage.from === from.value && old?.coverage.to === to.value));
  const next = '#/assets/' + asset.value + (reset ? '' : '?from=' + from.value + '&to=' + to.value);
  if (location.hash !== next) history.pushState(null, '', next);
  render();
}

try {
  assets = (await get('')).items.filter(a => a.frequency === 'monthly' && a.observationType === 'monthly_average');
  if (!assets.length) throw Error('Нет месячных рядов');
  asset.replaceChildren(...assets.map(a => new Option(a.name, a.id)));
  asset.disabled = false;
  asset.addEventListener('change', navigate);
  for (const field of [from, to]) field.addEventListener('input', navigate);
  window.addEventListener('hashchange', render);
  await render();
} catch {
  message('Не удалось получить список активов. Обновите страницу.');
}
