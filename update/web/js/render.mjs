import {
  APP_VERSION,
  CRYSTAL_ITEMS,
  FORMULA_ROWS,
  GAIN_MAIN,
  GAIN_MORE,
  GAIN_MORE_LAYOUT,
  PANEL_GROUPS,
  QUICK_CHIPS,
  SKILL_KEYS,
  ZONE_ROWS,
} from './config.mjs';
import { crystalValue, effectValues, skillLevelMult } from './calculator.mjs';
import { $, $$, esc, fmt, fmtPct, gainLabel, inputVal, n, num, pctOf } from './utils.mjs';

function fieldHTML(f, scope, state) {
  const v = state[scope][f.key];
  const unit = f.unit ? `<span class="unit">${esc(f.unit)}</span>` : '';
  const hint = f.hint ? `<span class="hint" title="${esc(f.hint)}">?</span>` : '';
  const minAttr = f.min !== undefined ? ` min="${f.min}"` : '';
  const cov = scope === 'gain' && f.key !== 'chaseProb'
    ? `<span class="cov-check"><input type="checkbox" data-cov="${f.key}">覆盖率</span>`
    : '';
  const covRow = scope === 'gain' && f.key !== 'chaseProb'
    ? `<span class="cov-row" data-cov-row="${f.key}" style="display:none">` +
      `<span>持续</span><input type="number" min="0" step="0.5" data-cov-dur="${f.key}" value="10">` +
      `<span>s</span><span>CD</span><input type="number" min="0" step="0.5" data-cov-cd="${f.key}" value="20"><span>s</span>` +
      `</span>`
    : '';

  return `<label class="field">` +
    `<span class="field-label">${esc(f.label)}${hint}${cov}</span>` +
    `<span class="input-wrap ${scope === 'gain' ? 'gain' : ''}">` +
      `<input type="number" inputmode="decimal" data-scope="${scope}" data-key="${f.key}" value="${inputVal(v)}" step="${f.step}"${minAttr}>` +
      `${unit}` +
    `</span>${covRow}` +
  `</label>`;
}

function renderGrouped(container, groups, scope, state) {
  container.innerHTML = groups.map(g => (
    `<div class="group"><div class="group-title">${esc(g.title)}</div><div class="grid">` +
    g.fields.map(f => fieldHTML(f, scope, state)).join('') +
    `</div></div>`
  )).join('');
}

export function renderStaticShell() {
  const verBadge = $('#appVersionBadge');
  if (verBadge) verBadge.textContent = APP_VERSION;

  const chipsEl = $('#quickChips');
  if (chipsEl) {
    chipsEl.innerHTML = QUICK_CHIPS.map(c => (
      `<button class="chip" type="button" data-key="${c.key}" data-val="${c.val}">${esc(c.text)}</button>`
    )).join('');
  }

  const skillTable = $('#skillTable');
  if (skillTable) {
    skillTable.innerHTML =
      `<div class="skill-head"><span>技能</span><span>等级</span><span>占本体</span></div>` +
      SKILL_KEYS.map(k => (
        `<div class="skill-row"><b>${k.toUpperCase()}</b>` +
        `<input type="number" min="0" step="1" value="0" data-skill="${k}" data-skill-field="level">` +
        `<input type="number" min="0" step="5" value="0" data-skill="${k}" data-skill-field="share"></div>`
      )).join('');
  }

  const crystalList = $('#crystalList');
  if (crystalList) {
    crystalList.innerHTML =
      `<div class="crystal-head"><span>词条</span><span>单颗</span><span>颗数</span><span>最终</span></div>` +
      CRYSTAL_ITEMS.map(item => (
        `<div class="crystal-row">` +
          `<div class="crystal-name"><b>${esc(item.name)}</b><span>${esc(item.desc)}</span></div>` +
          `<span class="crystal-mini"><input id="${item.rateId}" type="number" min="0" step="0.1" value="0"><i>%</i></span>` +
          `<span class="crystal-mini"><input id="${item.countId}" type="number" min="0" step="1" value="0"><i>颗</i></span>` +
          `<strong id="${item.valueId}">+0.0%</strong>` +
        `</div>`
      )).join('');
  }

  const formulaEl = $('#formulaList');
  if (formulaEl) {
    formulaEl.innerHTML = FORMULA_ROWS.map(r => `<code>${esc(r)}</code>`).join('');
  }

  const zoneBody = $('#zoneBody');
  if (zoneBody) {
    zoneBody.innerHTML = ZONE_ROWS.map(r => (
      `<tr><td>${esc(r[0])}</td><td class="cur">${esc(r[1])}</td><td class="cur">${esc(r[2])}</td></tr>`
    )).join('');
  }
}

export function renderProcList(state) {
  const el = $('#procList');
  if (!el) return;
  const mult = Math.max(0, n(state.proc.multiplier));
  const cd = Math.max(0, n(state.proc.cd));
  const modeTag = state.proc.includeInTotal === false ? '未计入总提升' : '已计入总提升';
  let text = '';
  if (mult > 0 && cd > 0) {
    const cur = effectValues(state, { mult, cd, type: state.proc.type });
    text = `当前输入（${modeTag}）：秒倍率 ${(mult / cd).toFixed(2)}/s · 秒伤 ${fmt(cur.perSec)}`;
    if (cur.eqEnh !== null) {
      text += `\n      等效强化自适应 ${cur.eqEnhPerSec.toFixed(2)}/s（${cur.eqEnh.toFixed(2)}x）`;
    }
    text += `\n      预估占比 +${cur.sharePct.toFixed(2)}%（经验区间 ${cur.shareMinPct.toFixed(2)}%~${cur.shareMaxPct.toFixed(2)}%）`;
  } else {
    text = '当前输入：填倍率和 CD 后自动计算并计入提升';
  }

  if (state.proc.effects.length) {
    const rows = state.proc.effects.map((eff, i) => {
      const v = effectValues(state, eff);
      let line = `#${i + 1}  倍率 ${num(eff.mult)}x · CD ${num(eff.cd)}s · ${eff.type || state.proc.type}\n` +
        `    秒倍率 ${(eff.mult / eff.cd).toFixed(2)}/s · 秒伤 ${fmt(v.perSec)}`;
      if (v.eqEnh !== null) {
        line += `\n    等效强化自适应 ${v.eqEnhPerSec.toFixed(2)}/s（等效倍率 ${v.eqEnh.toFixed(2)}x）`;
      }
      line += `\n    预估占比 +${v.sharePct.toFixed(2)}%（${v.shareMinPct.toFixed(2)}%~${v.shareMaxPct.toFixed(2)}%）`;
      return line;
    }).join('\n\n');

    const allActive = state.proc.effects.concat(mult > 0 && cd > 0 ? [{ mult, cd, type: state.proc.type }] : []);
    let totalSec = 0;
    let totalDps = 0;
    let totalEnh = 0;
    let totalShare = 0;
    let totalMin = 0;
    let totalMax = 0;
    allActive.forEach(eff => {
      const v = effectValues(state, eff);
      totalSec += eff.mult / eff.cd;
      totalDps += v.perSec;
      totalEnh += v.eqEnhPerSec;
      totalShare += v.sharePct;
      totalMin += v.shareMinPct;
      totalMax += v.shareMaxPct;
    });
    text += `\n\n${rows}\n\n综合（${modeTag}）：秒倍率 ${totalSec.toFixed(2)}/s · 秒伤 ${fmt(totalDps)}` +
      `\n      等效强化自适应 ${totalEnh.toFixed(2)}/s · 占比 +${totalShare.toFixed(2)}%（区间 ${totalMin.toFixed(2)}%~${totalMax.toFixed(2)}%）`;
  } else if (!(mult > 0 && cd > 0)) {
    text += '\n\n（尚未填写特效）';
  }
  el.textContent = text;
}

export function renderSkillSummary(state) {
  const el = $('#skillSummary');
  if (!el) return;
  const s = state.skillLevel || { all: 0, per: 0, skills: [] };
  const per = Math.max(0, n(s.per));
  let sum = 0;
  (s.skills || []).forEach(e => {
    sum += Math.max(0, n(e.share));
  });
  let text = `全技能等级 ${num(s.all)} 级 × 每级 ${num(per)}%（加到每个技能等级）\n单体占比合计 ${sum.toFixed(1)}%`;
  if (sum > 100) text += '（超过 100%，按比例归一）';
  text += `\n本体技能综合倍率 ×${skillLevelMult(state).toFixed(3)}`;
  el.textContent = text;
}

export function renderCrystalValues(state) {
  CRYSTAL_ITEMS.forEach(item => {
    const el = $(`#${item.valueId}`);
    if (el) el.textContent = `+${crystalValue(state, item.key).toFixed(1)}%`;
  });
}

export function updateGainStyles() {
  $$('#gainFields .field').forEach(field => {
    const input = field.querySelector('input[data-scope="gain"]');
    const wrap = field.querySelector('.input-wrap');
    if (!input || !wrap) return;
    wrap.classList.toggle('has-val', n(input.value) !== 0);
  });
}

export function updateChaseProbVisibility(state) {
  const input = document.querySelector('[data-key="chaseProb"]');
  if (!input) return;
  const field = input.closest('.field');
  if (!field) return;
  const hasChase = n(state.panel.chase) > 0 || n(state.gain.chase) > 0;
  field.style.display = hasChase ? '' : 'none';
}

export function renderAll(state) {
  renderGrouped($('#panelFields'), PANEL_GROUPS, 'panel', state);

  const gainMoreMap = new Map(GAIN_MORE.map(f => [f.key, f]));
  $('#gainFields').innerHTML =
    `<div class="group"><div class="group-title">主属性</div><div class="grid">` +
      GAIN_MAIN.map(f => fieldHTML(f, 'gain', state)).join('') +
    `</div></div>` +
    `<details class="adv" open><summary>更多乘区</summary>` +
      GAIN_MORE_LAYOUT.map(grp => {
        const html = grp.keys.map(k => {
          const f = gainMoreMap.get(k);
          return f ? fieldHTML(f, 'gain', state) : '';
        }).join('');
        return `<div class="group"><div class="group-title">${esc(grp.title)}</div><div class="grid" style="margin-top:8px">${html}</div></div>`;
      }).join('') +
    `</details>`;

  $('#shareBody').value = state.share.body;
  $('#shareEffect').value = state.share.effect;

  $$('#gainFields input[data-cov]').forEach(cb => {
    const key = cb.getAttribute('data-cov');
    const d = state.coverage.checks[key] || { enabled: false, duration: 10, cd: 20 };
    cb.checked = !!d.enabled;
    const row = document.querySelector(`[data-cov-row="${key}"]`);
    if (row) row.style.display = d.enabled ? 'flex' : 'none';
    const dur = document.querySelector(`[data-cov-dur="${key}"]`);
    const cd = document.querySelector(`[data-cov-cd="${key}"]`);
    if (dur) dur.value = d.duration;
    if (cd) cd.value = d.cd;
  });

  $('#procMult').value = state.proc.multiplier;
  $('#procCd').value = state.proc.cd;
  $('#procType').value = state.proc.type;
  const procShareEl = $('#procShareRate');
  if (procShareEl) procShareEl.value = state.proc.sharePerHalfSec;
  const procIncEl = $('#procIncludeInTotal');
  if (procIncEl) procIncEl.checked = state.proc.includeInTotal !== false;
  $('#alchemyMode').checked = !!state.alchemy;

  $$('#dmgSwitch button').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-dmg-mode') === state.damageMode);
  });

  $('#skillAll').value = state.skillLevel.all;
  $('#skillPer').value = state.skillLevel.per;
  $$('input[data-skill]').forEach(input => {
    const key = input.getAttribute('data-skill');
    const field = input.getAttribute('data-skill-field');
    const item = (state.skillLevel.skills || []).find(x => x.key === key);
    if (item) input.value = item[field] || 0;
  });

  $('#crystalEffect').value = state.crystal.effect;
  CRYSTAL_ITEMS.forEach(item => {
    const rateEl = $(`#${item.rateId}`);
    const countEl = $(`#${item.countId}`);
    if (rateEl) rateEl.value = state.crystal.values[item.key];
    if (countEl) countEl.value = state.crystal.counts[item.key];
  });

  renderCrystalValues(state);
  renderProcList(state);
  renderSkillSummary(state);
  updateGainStyles();
  updateChaseProbVisibility(state);
}

export function renderResults(state, summary) {
  const hero = $('#gainValue');
  if (hero) {
    hero.textContent = fmtPct(summary.gain);
    hero.className = 'hero-value' + (pctOf(summary.gain) < 0 ? ' neg' : '');
  }

  const soloList = $('#soloList');
  if (soloList) {
    soloList.innerHTML = summary.solo.length
      ? summary.solo.map(x => (
          `<div class="solo-row"><span>${esc(x.label || gainLabel(x.key, x.value))}</span>` +
          `<b${pctOf(x.gain) < 0 ? ' class="down"' : ''}>${fmtPct(x.gain)}</b></div>`
        )).join('')
      : '<div class="solo-row"><span>（暂无新增属性）</span><b>—</b></div>';
  }

  const d = summary.panelDerived;
  $('#attrTotal').textContent = num(d.attrTotal);
  $('#penPierceTotal').textContent = `${num(d.penPierceTotal)}%`;
  $('#penDefPct').textContent = `${num(d.penDefPct)}%`;
  $('#penDefAdaptive').textContent = num(d.penDefAdaptive);
  $('#penDefTotal').textContent = `${num(d.penDefTotal)}%${d.penDefTotal >= 100 ? '（满）' : ''}`;

  renderProcList(state);
}

export function switchTab(name) {
  $$('.tabs button').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-tab') === name);
  });
  $$('.tab-pane').forEach(pane => {
    pane.classList.toggle('active', pane.id === `tab-${name}`);
  });
}

export function formatCopySummary(state, summary) {
  const p = state.panel;
  const lines = [
    '【终之空 · 属性价值】',
    `属性 ${num(p.attr)} / 属性增幅 ${p.attrPct}%｜全面版 ${p.comprehensive}%｜物理/魔法伤害 ${p.dmg}%｜攻击/技伤 ${p.skill}%｜暴击 ${p.crit}%｜暴伤 ${p.critDmg}%｜全域 ${p.global}%`,
  ];
  const gs = Object.keys(state.gain)
    .filter(k => k !== 'chaseProb' && Math.abs(n(state.gain[k])) > 1e-9)
    .map(k => gainLabel(k, n(state.gain[k])));
  if (n(state.skillLevel.all) > 0 || (state.skillLevel.skills || []).some(s => n(s.level) > 0)) {
    gs.push('技能等级');
  }
  if (n(state.crystal.effect) > 0) {
    gs.push(`+${num(state.crystal.effect)}% 魔晶效果`);
  }
  if (summary.procContrib && summary.procContrib.soloGain > 1e-9) {
    gs.push(`特效伤害（等效 ${summary.procContrib.totalEqEnhPerSec.toFixed(2)}/s）`);
  }
  lines.push(`新增：${gs.length ? gs.join('、') : '无'}`);
  lines.push(`总提升率：${fmtPct(summary.gain)}`);
  const hasCov = Object.keys(state.coverage.checks || {}).some(
    k => state.coverage.checks[k] && state.coverage.checks[k].enabled,
  );
  lines.push(`本体 / 特效：${state.share.body}% / ${state.share.effect}%${hasCov ? '｜覆盖率按各乘区独立' : ''}`);
  return lines.join('\n');
}
