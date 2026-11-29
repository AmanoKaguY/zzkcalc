import { CRYSTAL_ITEMS } from './config.mjs';
import { applyTemplateState, resetGainState } from './state.mjs';
import {
  formatCopySummary,
  renderAll,
  renderCrystalValues,
  renderProcList,
  renderSkillSummary,
  switchTab,
  updateChaseProbVisibility,
  updateGainStyles,
} from './render.mjs';
import { $$, clamp, copyText, n, showToast } from './utils.mjs';

const CRYSTAL_RATE_MAP = Object.fromEntries(CRYSTAL_ITEMS.map(item => [item.rateId, item.key]));
const CRYSTAL_COUNT_MAP = Object.fromEntries(CRYSTAL_ITEMS.map(item => [item.countId, item.key]));

export function bindEvents(ctx) {
  const { getState, recalc, save } = ctx;

  document.addEventListener('input', e => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement)) return;
    const state = getState();

    const durKey = el.getAttribute('data-cov-dur');
    const cdKey = el.getAttribute('data-cov-cd');
    if (durKey || cdKey) {
      const dk = durKey || cdKey;
      if (!state.coverage.checks[dk]) state.coverage.checks[dk] = { enabled: true, duration: 10, cd: 20 };
      if (durKey) state.coverage.checks[dk].duration = Math.max(0, n(el.value));
      else state.coverage.checks[dk].cd = Math.max(0, n(el.value));
      recalc();
      save();
      return;
    }

    if (el.id === 'crystalEffect') {
      state.crystal.effect = Math.max(0, n(el.value));
      renderCrystalValues(state);
      recalc();
      save();
      return;
    }

    if (CRYSTAL_RATE_MAP[el.id]) {
      state.crystal.values[CRYSTAL_RATE_MAP[el.id]] = Math.max(0, n(el.value));
      renderCrystalValues(state);
      recalc();
      save();
      return;
    }

    if (CRYSTAL_COUNT_MAP[el.id]) {
      state.crystal.counts[CRYSTAL_COUNT_MAP[el.id]] = Math.max(0, n(el.value));
      renderCrystalValues(state);
      recalc();
      save();
      return;
    }

    const sk = el.getAttribute('data-skill');
    const skField = el.getAttribute('data-skill-field');
    if (sk && skField) {
      const item = (state.skillLevel.skills || []).find(x => x.key === sk);
      if (item) item[skField] = Math.max(0, n(el.value));
      renderSkillSummary(state);
      recalc();
      save();
      return;
    }

    if (el.id === 'skillAll' || el.id === 'skillPer') {
      state.skillLevel[el.id === 'skillAll' ? 'all' : 'per'] = Math.max(0, n(el.value));
      renderSkillSummary(state);
      recalc();
      save();
      return;
    }

    if (el.id === 'procMult' || el.id === 'procCd') {
      state.proc[el.id === 'procMult' ? 'multiplier' : 'cd'] = Math.max(0, n(el.value));
      recalc();
      save();
      return;
    }

    if (el.id === 'procShareRate') {
      state.proc.sharePerHalfSec = Math.max(0, n(el.value));
      recalc();
      save();
      return;
    }

    if (el.id === 'shareBody' || el.id === 'shareEffect') {
      const shareKey = el.id === 'shareBody' ? 'body' : 'effect';
      const otherKey = shareKey === 'body' ? 'effect' : 'body';
      const raw = n(el.value);
      const value = clamp(raw, 0, 100);
      if (raw !== value) el.value = String(value);
      const otherEl = document.getElementById(shareKey === 'body' ? 'shareEffect' : 'shareBody');
      const other = 100 - value;
      if (otherEl && n(otherEl.value) !== other) otherEl.value = String(other);
      state.share[shareKey] = value;
      state.share[otherKey] = other;
      recalc();
      save();
      return;
    }

    const scope = el.getAttribute('data-scope');
    const key = el.getAttribute('data-key');
    if (!scope || !key) return;
    state[scope][key] = n(el.value);
    if (scope === 'gain') updateGainStyles();
    updateChaseProbVisibility(state);
    recalc();
    save();
  });

  document.addEventListener('change', e => {
    const el = e.target;
    const state = getState();

    const covKey = el.getAttribute && el.getAttribute('data-cov');
    if (covKey) {
      const cd = state.coverage.checks[covKey] || { duration: 10, cd: 20 };
      cd.enabled = !!el.checked;
      state.coverage.checks[covKey] = cd;
      const row = document.querySelector(`[data-cov-row="${covKey}"]`);
      if (row) row.style.display = cd.enabled ? 'flex' : 'none';
      recalc();
      save();
      return;
    }

    if (el.id === 'alchemyMode') {
      state.alchemy = !!el.checked;
      recalc();
      save();
      return;
    }

    if (el.id === 'procType') {
      state.proc.type = el.value;
      recalc();
      save();
      return;
    }

    if (el.id === 'procIncludeInTotal') {
      state.proc.includeInTotal = !!el.checked;
      recalc();
      save(true);
    }
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const state = getState();

    const tab = btn.getAttribute('data-tab');
    if (tab) {
      state.activeTab = tab === 'panel' ? 'panel' : 'calc';
      switchTab(state.activeTab);
      save(true);
      return;
    }

    const dmgMode = btn.getAttribute('data-dmg-mode');
    if (dmgMode) {
      state.damageMode = dmgMode;
      $$('#dmgSwitch button').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-dmg-mode') === dmgMode);
      });
      recalc();
      save(true);
      return;
    }

    if (btn.id === 'procAdd') {
      const mult = Math.max(0, n(state.proc.multiplier));
      const cd = Math.max(0, n(state.proc.cd));
      if (mult <= 0 || cd <= 0) {
        showToast('倍率和 CD 必须大于 0');
        return;
      }
      state.proc.effects.push({ mult, cd, type: state.proc.type });
      state.proc.multiplier = 0;
      const multEl = document.getElementById('procMult');
      if (multEl) multEl.value = '0';
      recalc();
      save(true);
      return;
    }

    if (btn.id === 'procClear') {
      state.proc.effects = [];
      state.proc.multiplier = 0;
      const multEl = document.getElementById('procMult');
      if (multEl) multEl.value = '0';
      recalc();
      save(true);
      return;
    }

    if (btn.id === 'btnTemplate') {
      applyTemplateState(state);
      renderAll(state);
      recalc();
      save(true);
      showToast('已填入 550 模板');
      return;
    }

    if (btn.id === 'btnCopy') {
      const summary = recalc();
      void copyText(formatCopySummary(state, summary));
      return;
    }

    if (btn.id === 'btnReset') {
      resetGainState(state);
      renderAll(state);
      recalc();
      save(true);
      showToast('已重置提升率部分（基础面板已保留）');
      return;
    }

    const key = btn.getAttribute('data-key');
    if (key && btn.classList.contains('chip')) {
      state.gain[key] = n(state.gain[key]) + n(btn.getAttribute('data-val'));
      renderAll(state);
      recalc();
      save(true);
    }
  });

  document.addEventListener('blur', e => {
    const el = e.target;
    if (!el || el.tagName !== 'INPUT' || el.type !== 'number') return;
    if (el.value.trim() === '') {
      el.value = '0';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, true);
}
