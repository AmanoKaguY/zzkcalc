import { GAIN_MAIN, GAIN_MORE } from './config.mjs';

const ALL_GAIN_FIELDS = GAIN_MAIN.concat(GAIN_MORE);
const GAIN_FIELD_MAP = new Map(ALL_GAIN_FIELDS.map(f => [f.key, f]));

export function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function n(v) {
  const x = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(x) ? x : 0;
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

export function inputVal(v) {
  if (!Number.isFinite(v)) return '0';
  return String(Math.round(v * 1000) / 1000);
}

export function fmt(x) {
  if (!Number.isFinite(x) || x <= 0) return '—';
  if (x >= 1e8) return `${(x / 1e8).toFixed(2)} 亿`;
  if (x >= 1e4) return `${(x / 1e4).toFixed(2)} 万`;
  return Math.round(x).toLocaleString('zh-CN');
}

export function num(x) {
  if (Math.abs(x) >= 1000) return Math.round(x).toLocaleString('zh-CN');
  return String(Math.round(x * 10) / 10);
}

export function pctOf(gain) {
  return Math.round(gain * 1e4) / 100;
}

export function fmtPct(gain) {
  let v = pctOf(gain);
  if (Math.abs(v) < 0.005) v = 0;
  return `${v < 0 ? '' : '+'}${v.toFixed(2)}%`;
}

export function gainLabel(key, value) {
  const def = GAIN_FIELD_MAP.get(key);
  if (!def) return key;
  return `${value > 0 ? '+' : ''}${num(value)}${def.unit || ''} ${def.label}`;
}

export function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), 1800);
}

export async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制');
      return;
    } catch {
      // Fallback below.
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('已复制');
  } catch {
    showToast('复制失败');
  }
  document.body.removeChild(ta);
}
