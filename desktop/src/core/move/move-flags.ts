export interface MoveFlagDefinition {
  bit: number
  key: string
  label: string
  description: string
}

/**
 * Run&Bun 1.07 技能记录 `+0x0C` 的 32 位标志。
 *
 * bit 0–27 与 pokeemerald-nozlocke 的 `include/constants/pokemon.h` 对齐，
 * 并已用内置底版的拳类、牙类、波动、声音、球类、守住等技能分布交叉验证。
 */
export const moveFlagDefinitions: readonly MoveFlagDefinition[] = [
  { bit: 0, key: "contact", label: "接触类", description: "触发静电、粗糙皮肤等接触类效果。" },
  { bit: 1, key: "protectAffected", label: "受守住影响", description: "可以被守住、看穿等技能阻挡。" },
  { bit: 2, key: "magicCoatAffected", label: "受魔法反射影响", description: "可以被魔法反射弹回。" },
  { bit: 3, key: "snatchAffected", label: "受抢夺影响", description: "可以被抢夺抢走或转移。" },
  { bit: 4, key: "mirrorMoveAffected", label: "受鹦鹉学舌影响", description: "可以被鹦鹉学舌复制使用。" },
  { bit: 5, key: "kingsRockAffected", label: "可触发王者之证", description: "命中时可触发王者之证或锐利之牙的畏缩。" },
  { bit: 6, key: "highCrit", label: "易击中要害", description: "击中要害的概率提升一级。" },
  { bit: 7, key: "recklessBoost", label: "受舍身强化", description: "受「舍身」特性强化。" },
  { bit: 8, key: "ironFistBoost", label: "拳类 · 铁拳强化", description: "拳类招式，受「铁拳」特性强化。" },
  { bit: 9, key: "sheerForceBoost", label: "受强行强化", description: "受「强行」特性强化，并失去追加效果。" },
  { bit: 10, key: "strongJawBoost", label: "牙类 · 强壮之颚强化", description: "牙类招式，受「强壮之颚」特性强化。" },
  { bit: 11, key: "megaLauncherBoost", label: "波动类 · 超级发射器强化", description: "波动类招式，受「超级发射器」特性强化。" },
  { bit: 12, key: "statStagesIgnored", label: "无视能力变化", description: "伤害不受攻击和防御能力阶级影响。" },
  { bit: 13, key: "damageMinimize", label: "克制变小", description: "对处于「变小」状态的目标造成双倍伤害。" },
  { bit: 14, key: "damageUnderground", label: "可击中挖洞", description: "可击中挖洞中的目标并造成双倍伤害。" },
  { bit: 15, key: "damageUnderwater", label: "可击中潜水", description: "可击中潜水中的目标并造成双倍伤害。" },
  { bit: 16, key: "sound", label: "声音类", description: "声音类招式，受隔音等效果影响。" },
  { bit: 17, key: "ballistic", label: "弹类", description: "弹类招式，会被「防弹」特性免疫。" },
  { bit: 18, key: "protectionMove", label: "守住类招式", description: "守住类招式，连续使用成功概率会下降。" },
  { bit: 19, key: "powder", label: "粉末类", description: "粉末类招式，对草属性及防尘等目标无效。" },
  { bit: 20, key: "targetAbilityIgnored", label: "无视目标特性", description: "伤害计算无视目标特性。" },
  { bit: 21, key: "dance", label: "舞蹈类", description: "舞蹈类招式，可触发「舞者」特性。" },
  { bit: 22, key: "damageAirborneDouble", label: "空中目标双倍伤害", description: "可命中空中目标并造成双倍伤害。" },
  { bit: 23, key: "damageAirborne", label: "可击中空中目标", description: "可命中处于空中的目标。" },
  { bit: 24, key: "groundHitsUngrounded", label: "可命中飞行或飘浮", description: "地面属性招式对未接地目标按 1 倍伤害计算。" },
  { bit: 25, key: "thawUser", label: "可解除自身冰冻", description: "招式可解除使用者的冰冻状态。" },
  { bit: 26, key: "hitInSubstitute", label: "可击中替身", description: "可无视替身，直接攻击替身后的目标。" },
  { bit: 27, key: "twoStrikes", label: "连续攻击两次", description: "招式会连续攻击两次，每次可分别触发效果。" },
]

export const moveFlagMaximum = 0xffffffff

export function hasMoveFlag(flags: number, bit: number): boolean {
  if (!Number.isInteger(bit) || bit < 0 || bit > 31) throw new RangeError("技能标志位编号必须在 0 到 31 之间。")
  return ((flags >>> bit) & 1) === 1
}

export function setMoveFlag(flags: number, bit: number, enabled: boolean): number {
  if (!Number.isInteger(bit) || bit < 0 || bit > 31) throw new RangeError("技能标志位编号必须在 0 到 31 之间。")
  const mask = (1 << bit) >>> 0
  const next = enabled ? (flags | mask) : (flags & ~mask)
  return next >>> 0
}

export function formatMoveFlags(flags: number): string {
  return `0x${(flags >>> 0).toString(16).toUpperCase().padStart(8, "0")}`
}
