const canvas = document.querySelector('canvas'), tooltip = document.querySelector('output');
const ctx = canvas.getContext('2d');
const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 });
const month = new Intl.DateTimeFormat('ru-RU', { month:'short', year:'numeric', timeZone:'UTC' });
const short = p => p.date.slice(5,7) + '.' + p.date.slice(0,4);
export const label = p => month.format(new Date(p.date)) + ' · ' + number.format(p.price) + ' USD';
let points = [], index = 0, active = false;
let start = 0, span = 0;

export function showPoints(data) {
  points = data;
  index = data.length - 1;
  active = false;
  canvas.setAttribute('aria-valuemin', '1');
  canvas.setAttribute('aria-valuemax', String(points.length));
  draw();
}

function draw() {
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height || !points.length) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);
  ctx.font = '12px "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  const n = points.length, prices = points.map(p => p.price);
  let min = Math.min(...prices), max = Math.max(...prices);
  const step = (max - min || max * 0.1 || 1) / 4;
  if (min === max) { min -= step * 2; max += step * 2; }
  const ticks = Array.from({length:5}, (_, i) => number.format(+(min + step*i).toPrecision(6)));
  const left = Math.ceil(Math.max(...ticks.map(t => ctx.measureText(t).width))) + 12;
  const right = width - 6, top = n <= 2 ? 36 : 14, bottom = height - 33;
  const inset = n <= 2 ? Math.min((right-left)/4, 54) : 0;
  start = left + inset;
  span = right - left - 2*inset;
  const x = i => n === 1 ? (right + left)/2 : start + span*i/(n-1);
  const y = i => bottom - (prices[i] - min)/(max - min) * (bottom - top);
  ctx.textAlign = 'right';
  ticks.forEach((text, i) => {
    const pos = bottom - (bottom-top)*i/4;
    ctx.fillStyle = '#e5e9e3';
    ctx.fillRect(left, pos, right-left, 1);
    ctx.fillStyle = '#586258';
    ctx.fillText(text, left - 9, pos);
  });
  const steps = Math.min(n-1, Math.max(1, Math.floor(span/86)));
  for (let j=0; j<=steps; j++) {
    const i = Math.round(j*(n-1)/(steps || 1));
    ctx.textAlign = n <= 2 ? 'center' : j === 0 ? 'left' : j === steps ? 'right' : 'center';
    ctx.fillText(n > 120 ? points[i].date.slice(0,4) : short(points[i]), x(i), height-11);
  }
  ctx.strokeStyle = ctx.fillStyle = '#ae6906';
  if (n > 2) {
    ctx.beginPath();
    points.forEach((_,i) => ctx.lineTo(x(i), y(i)));
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  points.forEach((_,i) => {
    ctx.beginPath();
    ctx.arc(x(i), y(i), n <= 2 ? 4 : Math.min(3,Math.max(1.15,span/n/4)), 0, 2*Math.PI);
    ctx.fill();
    if (n <= 2) {
      ctx.textAlign = 'center';
      ctx.fillText(number.format(prices[i]) + ' USD', x(i), y(i)-17, Math.max(60,span-6));
    }
  });
  canvas.setAttribute('aria-valuenow', String(index + 1));
  canvas.setAttribute('aria-valuetext', label(points[index]));
  tooltip.textContent = '';
  if (!active) return;
  ctx.beginPath();
  ctx.arc(x(index),y(index),5,0,2*Math.PI);
  ctx.fillStyle = '#245d43';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  tooltip.textContent = label(points[index]);
  tooltip.style.left = Math.max(0,Math.min(width-tooltip.offsetWidth,x(index)-tooltip.offsetWidth/2)) + 'px';
  tooltip.style.top = (y(index) < 52 ? y(index)+12 : y(index)-42) + 'px';
}

function select(i) {
  const next = Math.max(0,Math.min(points.length-1,i));
  if (active && index === next) return;
  index = next;
  active = true;
  draw();
}
canvas.addEventListener('keydown', e => {
  const keys = { ArrowRight:index+1, ArrowUp:index+1, ArrowLeft:index-1, ArrowDown:index-1,
    Home:0, End:points.length-1 };
  if (!Object.hasOwn(keys,e.key)) return;
  e.preventDefault();
  select(keys[e.key]);
});
canvas.addEventListener('focus', () => select(index));
function inspect(e) { select(Math.round((e.offsetX-start)/span*(points.length-1))); }
canvas.addEventListener('pointermove', inspect);
canvas.addEventListener('pointerdown', inspect);
canvas.addEventListener('pointerleave', () => { if (!canvas.matches(':focus-visible')) { active=false; draw(); } });
canvas.addEventListener('blur', () => { active=false; draw(); });
new ResizeObserver(draw).observe(canvas);
