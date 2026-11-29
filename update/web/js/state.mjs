import { DEFAULTS, SKILL_KEYS } from './config.mjs';
import { clamp, clone, n } from './utils.mjs';

export function normalizeState(raw) {
  const out = clone(DEFAULTS);
  if (!raw || typeof raw !== 'object') return out;

  if (raw.panel && typeof raw.panel === 'object') {
    Object.keys(out.panel).forEach(k => {
      if (k in raw.panel) out.panel[k] = n(raw.panel[k]);
    });
  }

  if (raw.gain && typeof raw.gain === 'object') {
    Object.keys(out.gain).forEach(k => {
      if (k in raw.gain) out.gain[k] = n(raw.gain[k]);
    });
  }

  if (raw.share && typeof raw.share === 'object') {
    out.share.body = clamp(n(raw.share.body), 0, 100);
    out.share.effect = 100 - out.share.body;
  }

  if (raw.skillLevel && typeof raw.skillLevel === 'object') {
    out.skillLevel.all = Math.max(0, n(raw.skillLevel.all));
    out.skillLevel.per = Math.max(0, n(raw.skillLevel.per));
    out.skillLevel.skills = SKILL_KEYS.map(k => {
      const old = Array.isArray(raw.skillLevel.skills)
        ? raw.skillLevel.skills.find(x => x && x.key === k)
        : null;
      return {
        key: k,
        level: Math.max(0, n(old && old.level)),
        share: Math.max(0, n(old && old.share)),
      };
    });
  }

  if (raw.crystal && typeof raw.crystal === 'object') {
    out.crystal.effect = Math.max(0, n(raw.crystal.effect));
    if (raw.crystal.counts && typeof raw.crystal.counts === 'object') {
      ['forcePM', 'forceSkill', 'critForce', 'attrPct'].forEach(k => {
        if (k in raw.crystal.counts) out.crystal.counts[k] = Math.max(0, n(raw.crystal.counts[k]));
      });
    }
    if (raw.crystal.values && typeof raw.crystal.values === 'object') {
      ['forcePM', 'forceSkill', 'critForce', 'attrPct'].forEach(k => {
        if (k in raw.crystal.values) out.crystal.values[k] = Math.max(0, n(raw.crystal.values[k]));
      });
    }
  }

  if (raw.coverage && typeof raw.coverage === 'object') {
    out.coverage.checks = {};
    const rawChecks = raw.coverage.checks && typeof raw.coverage.checks === 'object' ? raw.coverage.checks : {};
    Object.keys(rawChecks).forEach(k => {
      const v = rawChecks[k];
      out.coverage.checks[k] = v && typeof v === 'object'
        ? { enabled: !!v.enabled, duration: Math.max(0, n(v.duration)), cd: Math.max(0, n(v.cd)) }
        : { enabled: !!v, duration: 10, cd: 20 };
    });
  }

  if (raw.proc && typeof raw.proc === 'object') {
    out.proc.effects = Array.isArray(raw.proc.effects)
      ? raw.proc.effects.map(e => ({
          mult: Math.max(0, n(e && e.mult)),
          cd: Math.max(0, n(e && e.cd)),
          type: e && e.type === '自适应伤害' ? '自适应伤害' : '强化自适应',
        })).filter(e => e.mult > 0 && e.cd > 0)
      : [];
    out.proc.multiplier = Math.max(0, n(raw.proc.multiplier));
    out.proc.cd = Math.max(0, n(raw.proc.cd));
    out.proc.type = raw.proc.type === '自适应伤害' ? '自适应伤害' : '强化自适应';
    if ('sharePerHalfSec' in raw.proc) {
      out.proc.sharePerHalfSec = Math.max(0, n(raw.proc.sharePerHalfSec));
    }
    out.proc.includeInTotal = raw.proc.includeInTotal !== false;
  }

  out.alchemy = raw.alchemy !== false;
  out.damageMode = (raw.damageMode === 'adaptive' || raw.damageMode === 'sword') ? raw.damageMode : 'enhance';
  out.activeTab = raw.activeTab === 'panel' ? 'panel' : 'calc';
  return out;
}

/**
 * 仅重置「提升率」相关输入，保留全部基础面板与基础配置：
 * - 重置：新增属性 (gain)、各乘区覆盖率勾选 (coverage.checks)、
 *        全技能等级与单体新增等级 (skillLevel.all / skills[*].level)、
 *        魔晶效果增加 (crystal.effect)、已添加的新增特效列表 (proc.effects)
 * - 保留：当前面板 (panel)、伤害占比 (share)、魔晶颗数与单颗数值 (crystal.counts/values)、
 *        每级提升%与技能占本体% (skillLevel.per / skills[*].share)、
 *        炼丹模式 (alchemy)、伤害模式 (damageMode)、特效占比换算系数与输入框配置
 */
export function resetGainState(state) {
  state.gain = clone(DEFAULTS.gain);
  state.coverage.checks = {};
  state.skillLevel.all = 0;
  state.skillLevel.skills = state.skillLevel.skills.map(item => ({
    key: item.key,
    level: 0,
    share: item.share,
  }));
  state.crystal.effect = 0;
  state.proc.multiplier = 0;
  state.proc.effects = [];
}

/**
 * 一键填入 600 面板模板，同时将新增属性归零（保持追伤概率默认 100%）。
 */
export function applyTemplateState(state) {
  state.panel = clone(DEFAULTS.panel);
  state.share = clone(DEFAULTS.share);
  resetGainState(state);
}
