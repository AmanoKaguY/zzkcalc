import { CRYSTAL_RATES, DEFAULTS, PROC_SHARE_RANGE } from './config.mjs';
import { clamp, n } from './utils.mjs';

const ZERO_GAIN = {};
Object.keys(DEFAULTS.gain).forEach(k => {
  if (k !== 'chaseProb') ZERO_GAIN[k] = 0;
});

export function crystalValue(state, key, { ignoreBoost = false } = {}) {
  const counts = (state.crystal && state.crystal.counts) || {};
  const raw = state.crystal && state.crystal.values ? state.crystal.values[key] : undefined;
  const rate = raw === undefined ? CRYSTAL_RATES[key] : n(raw);
  const boost = ignoreBoost ? 1 : 1 + Math.max(0, n(state.crystal && state.crystal.effect)) / 100;
  return Math.max(0, n(counts[key])) * rate * boost;
}

export function getCoverage(state, key) {
  const d = state.coverage && state.coverage.checks ? state.coverage.checks[key] : null;
  if (!d || !d.enabled) return 1;
  const dur = Math.max(0, n(d.duration));
  const cd = Math.max(0, n(d.cd));
  return cd > 0 ? clamp(dur / cd, 0, 1) : 0;
}

export function skillLevelMult(state) {
  const s = state.skillLevel || {};
  const per = Math.max(0, n(s.per)) / 100;
  const allLevel = Math.max(0, n(s.all));
  const allMult = 1 + allLevel * per;
  const entries = s.skills || [];
  let sum = 0;
  entries.forEach(e => {
    sum += Math.max(0, n(e.share)) / 100;
  });
  if (sum <= 0) return allMult;
  const norm = sum > 1 ? 1 / sum : 1;
  let weighted = (1 - Math.min(1, sum)) * allMult;
  entries.forEach(e => {
    const sh = (Math.max(0, n(e.share)) / 100) * norm;
    weighted += sh * (1 + (allLevel + Math.max(0, n(e.level))) * per);
  });
  return weighted;
}

function calcEffectiveArmor(state, p, g) {
  const penPanel = n(p.penPct) + n(p.penAdaptive) / 25;
  const penGain = (n(g.penPct) + n(g.penAdaptive) / 25) * (state.alchemy ? 5 / 6 : 1);
  const pen = clamp(penPanel + penGain, 0, 100) / 100;
  const effectivePen = 1 - Math.pow(1 - pen, 1.2);
  let armor = Math.max(0, n(p.armor) + n(g.armor)) * (1 - effectivePen) + Math.max(0, n(p.baseArmor) + n(g.baseArmor));
  armor *= Math.max(0.2, 1 - clamp((n(p.defIgnore) + n(g.defIgnore)) / 100, 0, 1));
  return armor;
}

function calcProcUnitPower(state, p, g, effType, { ignoreCrystalEffect = false } = {}) {
  const cOpts = { ignoreBoost: ignoreCrystalEffect };
  const a = (n(p.attr) + n(g.attr)) * (1 + (n(p.attrPct) + n(g.attrPct) + crystalValue(state, 'attrPct', cOpts)) / 100);
  const lv = n(p.level) + n(g.level) + n(p.extraLevel) + n(g.extraLevel);
  const diff = clamp(lv - n(p.enemyLevel), -77, 77);
  let levelMul = diff * 0.012;
  if (levelMul > 0) levelMul *= 1 + (n(p.levelIncrease) + n(g.levelIncrease)) / 100;
  const levelF = 1 + levelMul;

  const comp = n(p.comprehensive) + n(g.comprehensive);
  const dmg = 1 + (n(p.dmg) + n(g.dmg) + comp) / 100;
  const skill = 1 + (n(p.skill) + n(g.skill) + comp) / 100;
  const swordDmg = Math.max(0, n(p.swordDamage) + n(g.swordDamage));
  const global = 1 + (n(p.global) + n(g.global) + comp + swordDmg) / 100;

  const reductionIgnore = clamp((n(p.reductionIgnore) + n(g.reductionIgnore)) / 100, 0, 0.5);
  const remaining = 1 - reductionIgnore;
  const critChance = clamp(
    ((n(p.crit) + n(g.crit)) / 100) * (1 - (clamp(n(p.critResist), 0, 100) / 100) * remaining),
    0,
    1,
  );
  const critMult = 1.2 + ((n(p.critDmg) + n(g.critDmg) + comp) / 100) * (1 - (clamp(n(p.critDmgResist), 0, 100) / 100) * remaining);
  const critForce = 1 + (n(p.critForce) + n(g.critForce) + crystalValue(state, 'critForce', cOpts)) / 100;
  const critF = 1 + critChance * (critMult * critForce - 1);

  const forcePM = 1 + (n(p.forcePM) + n(g.forcePM) + crystalValue(state, 'forcePM', cOpts)) / 100;
  const forceSkill = 1 + (n(p.forceSkill) + n(g.forceSkill) + crystalValue(state, 'forceSkill', cOpts)) / 100;
  const effectF = 1 + (n(p.effectDeepen) + n(g.effectDeepen)) / 100;
  const effectExtraF = 1 + (n(p.effectExtra) + n(g.effectExtra)) / 100;
  const finalF = 1 + (n(p.finalIncrease) + n(g.finalIncrease)) / 100;
  const deepenF = 1 + (n(p.deepen) + n(g.deepen)) / 100;
  const vulnF = 1 + (n(p.vulnerability) + n(g.vulnerability)) / 100;

  const armor = calcEffectiveArmor(state, p, g);
  const defFEnh = 18 / (Math.sqrt(armor) + 18);
  const defFNormal = 10 / (Math.sqrt(armor) + 10);
  const defF = effType === '强化自适应' ? defFEnh : defFNormal;

  const pierce = clamp((n(p.pierce) + n(g.pierce) * (state.alchemy ? 5 / 6 : 1)) / 100, 0, 1);
  const pierceF = 1 - (clamp(n(p.targetReduction) + n(g.targetReduction), 0, 70) / 100) * (1 - pierce);
  const abilityRed = 1 - clamp(n(p.abilityReduction), 0, 70) / 100;
  const damageRed = 1 - clamp(n(p.damageReduction), 0, 70) / 100;
  const finalRed = 1 - clamp(n(p.finalReduction), 0, 70) / 100;

  const raw = a * dmg * skill * global * critF * forcePM * forceSkill * levelF * effectF * effectExtraF * finalF * deepenF * vulnF;
  const power = raw * defF * pierceF * abilityRed * damageRed * finalRed;
  return { power, defF, defFEnh, defFNormal, effectF, effectExtraF };
}

function procPanelEffectFactor(state) {
  const p = state.panel;
  const share = state.share || { body: 60, effect: 40 };
  const totalShare = Math.max(0.0001, n(share.body) + n(share.effect));
  const bodyW = n(share.body) / totalShare;
  const effectW = n(share.effect) / totalShare;

  const normalMult = (1 + n(p.normalDeepen) / 100) * (1 + n(p.normalExtra) / 100);
  const effectMult = (1 + n(p.effectDeepen) / 100) * (1 + n(p.effectExtra) / 100);
  const denom = bodyW * normalMult + effectW * effectMult;
  return denom > 0 ? effectMult / denom : 1;
}

export function effectValues(state, eff) {
  const p = state.panel;
  const effectEnhanced = eff.type === '强化自适应';
  const unit = calcProcUnitPower(state, p, ZERO_GAIN, eff.type);
  const perSec = (unit.power * eff.mult) / eff.cd;
  const eqEnh = effectEnhanced ? null : (eff.mult * unit.defF) / unit.defFEnh;
  const eqEnhPerSec = (eqEnh !== null ? eqEnh : eff.mult) / eff.cd;

  const shareRate = Math.max(0, n(state.proc && state.proc.sharePerHalfSec));
  const effFactor = procPanelEffectFactor(state);
  const sharePct = (eqEnhPerSec / 0.5) * shareRate * effFactor;
  const shareMinPct = (eqEnhPerSec / 0.5) * PROC_SHARE_RANGE.min * effFactor;
  const shareMaxPct = (eqEnhPerSec / 0.5) * PROC_SHARE_RANGE.max * effFactor;

  return {
    perSec,
    eqEnh,
    eqEnhPerSec,
    sharePct,
    shareMinPct,
    shareMaxPct,
  };
}

export function calcDamage(state, p, g, share, { ignoreSkillLevel = false, ignoreCrystalEffect = false } = {}) {
  const cOpts = { ignoreBoost: ignoreCrystalEffect };
  const a = (n(p.attr) + n(g.attr)) * (1 + (n(p.attrPct) + n(g.attrPct) + crystalValue(state, 'attrPct', cOpts)) / 100);
  const lv = n(p.level) + n(g.level) + n(p.extraLevel) + n(g.extraLevel);
  const diff = clamp(lv - n(p.enemyLevel), -77, 77);
  let levelMul = diff * 0.012;
  if (levelMul > 0) levelMul *= 1 + (n(p.levelIncrease) + n(g.levelIncrease)) / 100;
  const levelF = 1 + levelMul;

  const comp = n(p.comprehensive) + n(g.comprehensive);
  const dmg = 1 + (n(p.dmg) + n(g.dmg) + comp) / 100;
  const skill = 1 + (n(p.skill) + n(g.skill) + comp) / 100;
  const swordDmg = Math.max(0, n(p.swordDamage) + n(g.swordDamage));
  const global = 1 + (n(p.global) + n(g.global) + comp + (state.damageMode !== 'sword' ? swordDmg : 0)) / 100;

  const reductionIgnore = clamp((n(p.reductionIgnore) + n(g.reductionIgnore)) / 100, 0, 0.5);
  const remaining = 1 - reductionIgnore;
  const critChance = clamp(
    ((n(p.crit) + n(g.crit)) / 100) * (1 - (clamp(n(p.critResist), 0, 100) / 100) * remaining),
    0,
    1,
  );
  const critMult = 1.2 + ((n(p.critDmg) + n(g.critDmg) + comp) / 100) * (1 - (clamp(n(p.critDmgResist), 0, 100) / 100) * remaining);
  const critForce = 1 + (n(p.critForce) + n(g.critForce) + crystalValue(state, 'critForce', cOpts)) / 100;
  const critF = 1 + critChance * (critMult * critForce - 1);

  const forcePM = 1 + (n(p.forcePM) + n(g.forcePM) + crystalValue(state, 'forcePM', cOpts)) / 100;
  const forceSkill = 1 + (n(p.forceSkill) + n(g.forceSkill) + crystalValue(state, 'forceSkill', cOpts)) / 100;
  const finalF = 1 + (n(p.finalIncrease) + n(g.finalIncrease)) / 100;
  const deepenF = 1 + (n(p.deepen) + n(g.deepen)) / 100;
  const vulnF = 1 + (n(p.vulnerability) + n(g.vulnerability)) / 100;
  const normalBase = (1 + n(p.normalDeepen) / 100) * (1 + n(p.normalExtra) / 100);
  const normalNow = (1 + (n(p.normalDeepen) + n(g.normalDeepen)) / 100) * (1 + (n(p.normalExtra) + n(g.normalExtra)) / 100);
  const effectBase = (1 + n(p.effectDeepen) / 100) * (1 + n(p.effectExtra) / 100);
  const effectNow = (1 + (n(p.effectDeepen) + n(g.effectDeepen)) / 100) * (1 + (n(p.effectExtra) + n(g.effectExtra)) / 100);

  let common = a * levelF * dmg * skill * global * critF * forcePM * forceSkill * finalF * deepenF * vulnF;
  if (state.damageMode === 'sword' && swordDmg > 0) common *= 1 + swordDmg / 200;
  common *= 1 - clamp(n(p.abilityReduction), 0, 70) / 100;

  const armor = calcEffectiveArmor(state, p, g);
  const finalC = state.damageMode === 'enhance' ? 18 : 10;
  const defF = finalC / (Math.sqrt(armor) + finalC);

  const pierce = clamp((n(p.pierce) + n(g.pierce) * (state.alchemy ? 5 / 6 : 1)) / 100, 0, 1);
  const pierceF = 1 - (clamp(n(p.targetReduction) + n(g.targetReduction), 0, 70) / 100) * (1 - pierce);

  const cdBase = 1 / Math.max(0.5, 1 - clamp(n(p.cdReduce) / 100, 0, 0.5));
  const cdNow = 1 / Math.max(0.5, 1 - clamp((n(p.cdReduce) + n(g.cdReduce)) / 100, 0, 0.5));
  const timeBase = 1 + clamp(n(p.timeSpeed) / 100, 0, 1);
  const timeNow = 1 + clamp((n(p.timeSpeed) + n(g.timeSpeed)) / 100, 0, 1);
  const bodyFreqRel = (cdNow / cdBase) * (timeNow / timeBase);

  const totalShare = Math.max(0.0001, share.body + share.effect);
  const bodyW = share.body / totalShare;
  const effectW = share.effect / totalShare;

  const chaseBase = 1 + (n(p.chase) / 100) * (clamp(n(p.chaseProb), 0, 100) / 100);
  const chaseProb = clamp(g.chaseProb !== undefined ? n(g.chaseProb) : n(p.chaseProb), 0, 100) / 100;
  const chaseNow = 1 + ((n(p.chase) + n(g.chase)) / 100) * chaseProb;

  let bodyRel = (normalBase > 0 ? normalNow / normalBase : 1) * (chaseBase > 0 ? chaseNow / chaseBase : 1) * bodyFreqRel;
  if (!ignoreSkillLevel) bodyRel *= skillLevelMult(state);
  const effectRel = effectBase > 0 ? effectNow / effectBase : 1;

  let total = common * (bodyW * bodyRel + effectW * effectRel) * defF * pierceF;
  total *= 1 - clamp(n(p.damageReduction), 0, 70) / 100;
  total *= 1 - clamp(n(p.finalReduction), 0, 70) / 100;
  return total;
}

export function getActiveProcEntries(state) {
  const proc = state.proc;
  if (!proc) return [];
  const list = Array.isArray(proc.effects)
    ? proc.effects.filter(e => Math.max(0, n(e && e.mult)) > 0 && Math.max(0, n(e && e.cd)) > 0)
    : [];
  const curMult = Math.max(0, n(proc.multiplier));
  const curCd = Math.max(0, n(proc.cd));
  if (curMult > 0 && curCd > 0) {
    return list.concat([{ mult: curMult, cd: curCd, type: proc.type || '强化自适应' }]);
  }
  return list;
}

export function calcAddedProcsContribution(state, p, gEff, base) {
  const proc = state.proc;
  const entries = getActiveProcEntries(state);
  if (!proc || proc.includeInTotal === false || !entries.length || base <= 0) {
    return { soloGain: 0, afterAddedDps: 0, totalEqEnhPerSec: 0 };
  }

  const shareRate = Math.max(0, n(proc.sharePerHalfSec));
  const effFactor = procPanelEffectFactor(state);

  const baseEnhUnit = calcProcUnitPower(state, p, ZERO_GAIN, '强化自适应', { ignoreCrystalEffect: true });
  const baseNormUnit = calcProcUnitPower(state, p, ZERO_GAIN, '自适应伤害', { ignoreCrystalEffect: true });
  const afterEnhUnit = calcProcUnitPower(state, p, gEff, '强化自适应', { ignoreCrystalEffect: false });
  const afterNormUnit = calcProcUnitPower(state, p, gEff, '自适应伤害', { ignoreCrystalEffect: false });

  const scaleEnh = baseEnhUnit.power > 0 ? afterEnhUnit.power / baseEnhUnit.power : 1;
  const scaleNorm = baseNormUnit.power > 0 ? afterNormUnit.power / baseNormUnit.power : 1;

  let soloGain = 0;
  let afterAddedDps = 0;
  let totalEqEnhPerSec = 0;

  entries.forEach(eff => {
    const mult = Math.max(0, n(eff.mult));
    const cd = Math.max(0, n(eff.cd));
    if (mult <= 0 || cd <= 0) return;

    const isEnh = eff.type !== '自适应伤害';
    const eqEnhSec = isEnh
      ? mult / cd
      : (mult / cd) * (baseNormUnit.defF / baseEnhUnit.defFEnh);
    totalEqEnhPerSec += eqEnhSec;

    const baseRatio = (eqEnhSec / 0.5) * (shareRate / 100) * effFactor;
    soloGain += baseRatio;
    afterAddedDps += base * baseRatio * (isEnh ? scaleEnh : scaleNorm);
  });

  return { soloGain, afterAddedDps, totalEqEnhPerSec };
}

export function computeSummary(state) {
  const p = state.panel;
  const g = state.gain;
  const base = calcDamage(state, p, ZERO_GAIN, state.share, {
    ignoreSkillLevel: true,
    ignoreCrystalEffect: true,
  });

  const gEff = {};
  Object.keys(g).forEach(k => {
    gEff[k] = k === 'chaseProb' ? n(g[k]) : n(g[k]) * getCoverage(state, k);
  });

  const mainAfter = calcDamage(state, p, gEff, state.share);
  const procContrib = calcAddedProcsContribution(state, p, gEff, base);
  const after = mainAfter + procContrib.afterAddedDps;
  const gain = base > 0 ? after / base - 1 : 0;

  const activeKeys = Object.keys(g).filter(k => k !== 'chaseProb' && Math.abs(n(g[k])) > 1e-9);
  const solo = activeKeys.map(k => {
    const one = { [k]: n(g[k]) * getCoverage(state, k) };
    if (k === 'chase') one.chaseProb = n(g.chaseProb);
    const val = calcDamage(state, p, one, state.share, {
      ignoreSkillLevel: true,
      ignoreCrystalEffect: true,
    });
    return {
      key: k,
      value: n(g[k]),
      gain: base > 0 ? val / base - 1 : 0,
    };
  });

  const skillOnly = calcDamage(state, p, ZERO_GAIN, state.share, {
    ignoreSkillLevel: false,
    ignoreCrystalEffect: true,
  });
  const crystalOnly = calcDamage(state, p, ZERO_GAIN, state.share, {
    ignoreSkillLevel: true,
    ignoreCrystalEffect: false,
  });

  if (base > 0 && skillOnly / base - 1 > 1e-9) {
    solo.push({ label: '技能等级', gain: skillOnly / base - 1 });
  }
  if (base > 0 && crystalOnly / base - 1 > 1e-9) {
    solo.push({ label: '魔晶效果', gain: crystalOnly / base - 1 });
  }
  if (procContrib.soloGain > 1e-9) {
    solo.push({
      label: `特效伤害（等效 ${procContrib.totalEqEnhPerSec.toFixed(2)}/s）`,
      gain: procContrib.soloGain,
    });
  }
  solo.sort((a, b) => b.gain - a.gain);

  const penDefTotal = clamp(n(p.penPct) + n(p.penAdaptive) / 25, 0, 100);
  const panelDerived = {
    attrTotal: n(p.attr) * (1 + (n(p.attrPct) + crystalValue(state, 'attrPct')) / 100),
    penPierceTotal: n(p.pierce),
    penDefPct: n(p.penPct),
    penDefAdaptive: n(p.penAdaptive),
    penDefTotal,
  };

  return { base, after, gain, solo, panelDerived, procContrib };
}
