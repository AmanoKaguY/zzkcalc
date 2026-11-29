export const APP_VERSION = 'v3.3.6';
export const STORE_KEY = 'zzk-value-calc-v7';

export const PROC_SHARE_RANGE = { min: 2.5, default: 3.0, max: 3.5 };

export const SKILL_KEYS = ['q', 'w', 'e', 'r', 'f'];

export const CRYSTAL_RATES = {
  forcePM: 2.5,
  forceSkill: 2.5,
  critForce: 2.0,
  attrPct: 3.0,
};

export const CRYSTAL_ITEMS = [
  { key: 'forcePM', name: '蓝 · 武略', desc: 'Lv5 物魔增幅', rateId: 'crystalForcePMRate', countId: 'crystalForcePM', valueId: 'crystalForcePMValue' },
  { key: 'forceSkill', name: '黄 · 战技', desc: 'Lv5 技伤增幅', rateId: 'crystalForceSkillRate', countId: 'crystalForceSkill', valueId: 'crystalForceSkillValue' },
  { key: 'critForce', name: '红 · 神眼', desc: 'Lv5 暴击效果', rateId: 'crystalCritForceRate', countId: 'crystalCritForce', valueId: 'crystalCritForceValue' },
  { key: 'attrPct', name: '绿 · 雄略', desc: 'Lv5 主属性增幅', rateId: 'crystalAttrPctRate', countId: 'crystalAttrPct', valueId: 'crystalAttrPctValue' },
];

export const DEFAULTS = {
  panel: {
    attr: 35000, attrPct: 240, level: 100, extraLevel: 0, levelIncrease: 0, comprehensive: 0,
    dmg: 550, skill: 240, crit: 200, critDmg: 550, global: 160,
    pierce: 90, penPct: 90, penAdaptive: 0, defIgnore: 0,
    critForce: 20, critResist: 50, critDmgResist: 50, reductionIgnore: 0, enemyLevel: 105,
    armor: 2450, baseArmor: 500, targetReduction: 75,
    abilityReduction: 30, attackReduction: 30,
    damageReduction: 70, finalReduction: 70,
    cdReduce: 35, timeSpeed: 0, interval: 1,
    forcePM: 35, forceSkill: 35, swordDamage: 0, normalDeepen: 0, normalExtra: 0, effectDeepen: 0, effectExtra: 0,
    finalIncrease: 0, deepen: 0, vulnerability: 0, chase: 0, chaseProb: 100,
  },
  gain: {
    attr: 0, attrPct: 0, extraLevel: 0, comprehensive: 0, levelIncrease: 0,
    dmg: 0, skill: 0, crit: 0, critDmg: 0, global: 0,
    pierce: 0, penPct: 0, penAdaptive: 0, defIgnore: 0, reductionIgnore: 0,
    critForce: 0, cdReduce: 0, timeSpeed: 0,
    forcePM: 0, forceSkill: 0, swordDamage: 0, normalDeepen: 0, normalExtra: 0, effectDeepen: 0, effectExtra: 0,
    finalIncrease: 0, deepen: 0, vulnerability: 0, chase: 0, chaseProb: 100,
  },
  share: { body: 60, effect: 40 },
  skillLevel: {
    all: 0,
    per: 10,
    skills: [
      { key: 'q', level: 0, share: 0 },
      { key: 'w', level: 0, share: 0 },
      { key: 'e', level: 0, share: 0 },
      { key: 'r', level: 0, share: 0 },
      { key: 'f', level: 0, share: 0 },
    ],
  },
  crystal: {
    effect: 0,
    counts: { forcePM: 0, forceSkill: 0, critForce: 0, attrPct: 0 },
    values: { forcePM: 2.5, forceSkill: 2.5, critForce: 2.0, attrPct: 3.0 },
  },
  coverage: { checks: {} },
  proc: {
    multiplier: 0,
    type: '强化自适应',
    cd: 30,
    sharePerHalfSec: 3.0,
    includeInTotal: true,
    effects: [],
  },
  alchemy: true,
  damageMode: 'enhance',
  activeTab: 'calc',
  cost: 0,
};

export const PANEL_GROUPS = [
  {
    title: '基础',
    fields: [
      { key: 'attr', label: '属性', step: 100, hint: '攻击 / 主属性合并' },
      { key: 'attrPct', label: '属性增幅', unit: '%', step: 5 },
    ],
  },
  {
    title: '伤害乘区',
    fields: [
      { key: 'dmg', label: '物理/魔法伤害', unit: '%', step: 5 },
      { key: 'skill', label: '攻击/技伤', unit: '%', step: 5, hint: '攻击伤害 / 技能伤害 / 攻击增幅合并' },
      { key: 'swordDamage', label: '剑术伤害', unit: '%', step: 5, hint: '大于0时按剑术伤害类型计算，期望 ×(1+值/2)' },
      { key: 'crit', label: '暴击', unit: '%', step: 5 },
      { key: 'critDmg', label: '暴伤', unit: '%', step: 5 },
      { key: 'global', label: '全域', unit: '%', step: 5 },
    ],
  },
  {
    title: '穿透',
    fields: [
      { key: 'pierce', label: '双穿', unit: '%', step: 5 },
      { key: 'penPct', label: '穿透%', unit: '%', step: 5 },
      { key: 'penAdaptive', label: '自适应穿透', step: 25, hint: '25 固定 = 1% 穿透' },
      { key: 'defIgnore', label: '防御忽视', unit: '%', step: 5 },
      { key: 'reductionIgnore', label: '抗性忽视', unit: '%', step: 5, hint: '同时削暴击/暴伤抗性，上限50%' },
    ],
  },
  {
    title: '等级 / 频率',
    fields: [
      { key: 'level', label: '角色等级', step: 1 },
      { key: 'extraLevel', label: '额外等级', step: 1 },
      { key: 'levelIncrease', label: '额外等级压制', unit: '%', step: 5 },
      { key: 'cdReduce', label: '冷却缩短（CD）', unit: '%', step: 5, hint: '默认35%，上限50%，频率 × 1/(1-CD)' },
      { key: 'timeSpeed', label: '时间流速', unit: '%', step: 5, hint: '上限100%，频率 × (1+时速)' },
      { key: 'interval', label: '攻击间隔', unit: 's', step: 0.05, min: 0.05 },
    ],
  },
  {
    title: '增幅 / 加深',
    fields: [
      { key: 'forcePM', label: '物理魔法增幅', unit: '%', step: 5 },
      { key: 'forceSkill', label: '攻击/技伤增幅', unit: '%', step: 5 },
      { key: 'critForce', label: '暴击效果', unit: '%', step: 5 },
      { key: 'normalDeepen', label: '非特效伤害', unit: '%', step: 5 },
      { key: 'normalExtra', label: '非特效伤害加深', unit: '%', step: 5 },
      { key: 'effectDeepen', label: '特效伤害', unit: '%', step: 5 },
      { key: 'effectExtra', label: '特效伤害加深', unit: '%', step: 5 },
      { key: 'finalIncrease', label: '伤害提高', unit: '%', step: 5 },
      { key: 'deepen', label: '伤害加深（独立乘区）', unit: '%', step: 5, hint: '多个独立加深先乘算再填等效值' },
      { key: 'vulnerability', label: '易伤', unit: '%', step: 5 },
      { key: 'chase', label: '追伤（仅本体）', unit: '%', step: 5 },
    ],
  },
  {
    title: '敌方抗性',
    fields: [
      { key: 'critResist', label: '敌方暴击抗性', unit: '%', step: 5 },
      { key: 'critDmgResist', label: '敌方暴伤抗性', unit: '%', step: 5 },
      { key: 'attackReduction', label: '敌方攻击减免（展示）', unit: '%', step: 5 },
      { key: 'abilityReduction', label: '敌方技能减免', unit: '%', step: 5 },
      { key: 'targetReduction', label: '敌方物理/魔法减免', unit: '%', step: 5, hint: '数据75%，计算上限70%' },
      { key: 'damageReduction', label: '敌方全域减免', unit: '%', step: 5 },
      { key: 'finalReduction', label: '敌方最终减免', unit: '%', step: 5 },
    ],
  },
  {
    title: '敌方基础',
    fields: [
      { key: 'enemyLevel', label: '终末 boss 等级', step: 1 },
      { key: 'armor', label: '敌方护甲（面板）', step: 50 },
      { key: 'baseArmor', label: '额外基础护甲', step: 50 },
    ],
  },
];

export const GAIN_MAIN = [
  { key: 'attr', label: '属性', step: 100 },
  { key: 'attrPct', label: '属性增幅', unit: '%', step: 5 },
  { key: 'dmg', label: '物理/魔法伤害', unit: '%', step: 5 },
  { key: 'skill', label: '攻击/技伤', unit: '%', step: 5 },
  { key: 'crit', label: '暴击', unit: '%', step: 5 },
  { key: 'critDmg', label: '暴伤', unit: '%', step: 5 },
  { key: 'global', label: '全域', unit: '%', step: 5 },
  { key: 'pierce', label: '双穿', unit: '%', step: 5 },
  { key: 'penPct', label: '穿透%', unit: '%', step: 5 },
  { key: 'penAdaptive', label: '自适应穿透', step: 25, hint: '25点=1%防穿，200点=8%' },
];

export const GAIN_MORE = [
  { key: 'extraLevel', label: '额外等级', step: 1 },
  { key: 'levelIncrease', label: '额外等级压制', unit: '%', step: 5, hint: '仅等级高于目标时放大等级差收益' },
  { key: 'comprehensive', label: '全面版提高', unit: '%', step: 5 },
  { key: 'defIgnore', label: '防御忽视', unit: '%', step: 5 },
  { key: 'reductionIgnore', label: '抗性忽视', unit: '%', step: 5 },
  { key: 'critForce', label: '暴击效果', unit: '%', step: 5 },
  { key: 'forcePM', label: '物理魔法增幅', unit: '%', step: 5 },
  { key: 'forceSkill', label: '攻击/技伤增幅', unit: '%', step: 5 },
  { key: 'swordDamage', label: '剑术伤害', unit: '%', step: 5, hint: '大于0时按剑术伤害类型计算' },
  { key: 'normalDeepen', label: '非特效伤害', unit: '%', step: 5 },
  { key: 'normalExtra', label: '非特效伤害加深', unit: '%', step: 5 },
  { key: 'effectDeepen', label: '特效伤害', unit: '%', step: 5 },
  { key: 'effectExtra', label: '特效伤害加深', unit: '%', step: 5 },
  { key: 'finalIncrease', label: '伤害提高', unit: '%', step: 5 },
  { key: 'deepen', label: '伤害加深（独立乘区）', unit: '%', step: 5 },
  { key: 'vulnerability', label: '易伤', unit: '%', step: 5 },
  { key: 'chase', label: '追伤（仅本体）', unit: '%', step: 5 },
  { key: 'chaseProb', label: '追伤概率', unit: '%', step: 5, hint: '追伤为0时无需填，默认100%' },
  { key: 'cdReduce', label: '冷却缩短（仅本体）', unit: '%', step: 5, hint: '面板默认35%，上限50%，仅作用于本体技能频率' },
  { key: 'timeSpeed', label: '时间流速（仅本体）', unit: '%', step: 5, hint: '上限100%，按 1+min(100%,时速) 计算，仅作用于本体' },
];

export const GAIN_MORE_LAYOUT = [
  { title: '增幅', keys: ['forcePM', 'forceSkill', 'swordDamage', 'critForce'] },
  { title: '本体', keys: ['normalDeepen', 'normalExtra', 'chase', 'chaseProb', 'cdReduce', 'timeSpeed'] },
  { title: '特效', keys: ['effectDeepen', 'effectExtra'] },
  { title: '通用', keys: ['comprehensive', 'finalIncrease', 'deepen', 'vulnerability'] },
  { title: '穿透 / 等级', keys: ['defIgnore', 'reductionIgnore', 'extraLevel', 'levelIncrease'] },
];

export const QUICK_CHIPS = [
  { key: 'dmg', val: 50, text: '+50% 物理/魔法伤害' },
  { key: 'skill', val: 20, text: '+20% 攻击/技伤' },
  { key: 'crit', val: 10, text: '+10% 暴击' },
  { key: 'critDmg', val: 50, text: '+50% 暴伤' },
  { key: 'global', val: 20, text: '+20% 全域' },
  { key: 'penPct', val: 10, text: '+10% 穿透' },
  { key: 'pierce', val: 10, text: '+10% 双穿' },
];

export const FORMULA_ROWS = [
  '属性 = 属性 × (1 + 属性增幅%)',
  '伤害模式 = 本体：强化 C=18；自适应/剑术 C=10；剑术模式才吃剑术乘区',
  '特效类型 = 特效单独选择强化自适应 C=18 / 自适应 C=10，不跟随顶部开关',
  '特效占比 = 0.5/s 等效强化自适应默认折算 3.0% 总伤害占比（经验区间 2.5%~3.5%，可调）；已添加特效并入总提升',
  '穿透合计 = min(100%, 穿透% + 自适应穿透/25)；终末护甲 p_eff = 1−(1−p)^1.2',
  '终末护甲 = C / (sqrt(armor) + C)，armor = 面板护甲×(1−p_eff) + 基础护甲，再乘防御忽视',
  '剑术伤害 = 仅剑术模式：随机1~1+值，期望×(1+值/2)；其他模式当全域',
  '全面版提高 = 双伤/技伤/暴伤/全域各 +N 个百分点，双穿和暴击不吃',
  '覆盖率 = min(1, 持续时间 / CD)，只折算新增属性',
  '等级 = 1 + (等级+额外等级 − 敌方等级) × 1.2%',
  '炼丹模式 = 面板穿透已是折算值；新增双穿/防穿/自适应 × 0.8333',
  '额外等级压制 = 仅当 等级+额外等级 > 敌方等级 时：等级差×1.2% ×(1+面板与新增额外等级压制%)',
  '暴击期望 = 1 + 暴击率 × (暴击总倍率 × (1+暴击效果) − 1)',
  '技能等级 = (1−Σ占比)×(1+全等级×每级%) + Σ占比×(1+(全等级+单体等级)×每级%)，只乘本体',
  '魔晶效果 = 每个魔晶词条 ×(1+魔晶效果增加%)',
  '本体 = 物理/魔法伤害 × 攻击/技伤 × 全域 × 暴击 × 物理魔法增幅 × (1+攻击/技伤增幅) × (1+非特效伤害) × (1+非特效伤害加深) × 技能等级 × (1−技能减免)',
  '特效 = 物理/魔法伤害 × 攻击/技伤 × 全域 × 暴击 × 物理魔法增幅 × (1+特效伤害) × (1+特效伤害加深) × (1+攻击/技伤增幅) × (1−技能减免)',
  '公共 = 伤害提高 × 伤害加深 × 易伤 × 等级 × 防御 × 双穿',
  '敌方减免 = 攻击减免仅展示；技能减免→本体+特效；物魔减免→双穿；全域/最终→总伤害',
  '防御忽视 = 有效护甲 × (1 − 防御忽视)，最低 ×0.2',
  '抗性忽视 = 剩余抗性 = 抗性 × (1 − min(0.5, 忽视))；50%抗性+50%忽视=25%',
  '冷却缩短 = 1 / max(0.5, 1 − min(50%, 冷却缩短%))，默认面板 35%，仅作用于本体',
  '时间流速 = 1 + min(100%, 时间流速%)，与冷却缩短独立乘算，仅作用于本体',
  '追伤 = 1 + 追伤% × 追伤概率%',
  '总输出 = 属性 × [本体占比 × 本体 × 冷却与时速相对倍率 × (1+追伤×追伤概率) + 特效占比 × 特效]',
];

export const ZONE_ROWS = [
  ['属性 / 属性增幅', 'attack / primary / attack_p / primary_p', '基础面板，属性×(1+属性增幅)'],
  ['全面版提高', 'comprehensive', '双伤/技伤/暴伤/全域各 +N 个百分点，双穿和暴击不吃'],
  ['伤害模式', 'damage_mode', '本体强化C=18/自适应C=10/剑术C=10；特效单独选类型，不跟随开关'],
  ['覆盖率', 'duration / cd', '新增属性按覆盖率折算'],
  ['物理/魔法伤害', 'physical_damage_increased / magic_damage_increased', '本体 + 特效'],
  ['攻击/技伤', 'attack_damage_increased / ability_damage_increased', '本体 + 特效'],
  ['剑术伤害', 'damage_increased_dt_28', '仅剑术模式：随机1~1+值，期望×(1+值/2)；其他模式当全域'],
  ['暴击 / 暴伤', 'physical/magic_critical_chance/damage', '本体 + 特效'],
  ['暴击效果', 'critical_force', '暴击时额外乘区'],
  ['全域', 'damage_increased', '本体 + 特效'],
  ['双穿', 'physical/magic_damage_pierce', '对敌方物理/魔法减免'],
  ['炼丹模式', 'pierceMultiplier', '面板穿透已折算；新增穿透×0.8333'],
  ['穿透%', 'def_pierce_p', '敌方护甲百分比'],
  ['自适应穿透', 'def_pierce_a', '25固定=1%穿透；与穿透%相加，合计上限100%'],
  ['防御忽视', 'def_ignore', '有效护甲×(1−值)，最低×0.2'],
  ['抗性忽视', 'reduction_ignore', '抗性×(1−min(0.5,忽视))；50%抗性+50%忽视=25%'],
  ['敌方暴击抗性', 'critical_chance_reduction', '暴击率×(1−抗性×剩余)，默认50%'],
  ['敌方暴伤抗性', 'critical_damage_reduction', '暴伤×(1−抗性×剩余)，默认50%'],
  ['敌方攻击减免', 'attack_reduction', '仅展示，不参与计算'],
  ['敌方技能减免', 'ability_reduction', '本体+特效，默认30%'],
  ['敌方物理/魔法减免', 'physical/magic_damage_reduction', '吃双穿，默认75%，计算上限70%'],
  ['敌方全域/最终减免', 'damage_reduction / final_reduction', '总伤害，默认各70%'],
  ['等级 / 额外等级', 'level', '等级差×1.2%/级'],
  ['技能等级', 'all_level / skill_level', '全技能+Q/W/E/R/F，按每级提升%折算；占比乘本体'],
  ['魔晶效果', 'mjs_p', '所有魔晶词条 ×(1+值)'],
  ['额外等级压制', 'level_increase', '面板+新增合计；仅等级高于目标时放大等级差收益'],
  ['冷却缩短（CD）', 'ability_cool_reduce', '仅本体，默认35%，上限50%，频率×1/(1−CD)'],
  ['时间流速', 'time_speed', '仅本体，上限100%，频率×(1+min(100%,时速))'],
  ['物理魔法增幅', 'physical_damage_force / magic_damage_force', '本体+特效'],
  ['攻击/技伤增幅', 'ability_force', '本体+特效'],
  ['非特效伤害', 'normal_increased', '本体'],
  ['非特效伤害加深', '独立乘区', '本体'],
  ['特效伤害', 'effect_increased', '特效'],
  ['特效伤害加深', '独立乘区', '特效'],
  ['伤害提高', 'final_increase', '本体+特效'],
  ['伤害加深（独立）', '独立乘区', '本体+特效'],
  ['易伤', 'vulnerability', '目标受到伤害提高'],
  ['追伤', 'fujiaDamage / s_附加', '仅本体，实际按追伤×追伤概率'],
];
