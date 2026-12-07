import rawCards from './cards.json'
import type { CardData } from '../types'

/** 数据与视图分离（PRD §2.3）：视图层只从这里拿数据 */
export const cards = rawCards as CardData[]

/**
 * id → 卡（O(1) 查表）。
 * 为什么必须有：两个视图都在 React 渲染路径里按 id 找当前卡 ——
 * MindView 滚动时每帧重渲染、Museum 每次开卡都重渲染，用 `cards.find`
 * 就是每帧扫 1435 张卡。查找只在模块加载时建一次表，之后纯读。
 */
const CARD_BY_ID = new Map<string, CardData>(cards.map((c) => [c.id, c]))

export function cardById(id: string | null | undefined): CardData | null {
  return id ? CARD_BY_ID.get(id) ?? null : null
}

export const disciplines = Array.from(new Set(cards.map((c) => c.discipline)))

/** 学科 -> 专属全息色相（用于卡片色彩线条与左侧分类） */
export const DISCIPLINE_HUE: Record<string, number> = {
  心理学: 330,
  经济学: 40,
  社会学: 200,
  /* 逻辑学：靛蓝，落在社会学青 200 与哲学紫 260 之间 */
  逻辑学: 240,
  哲学: 260,
  /* 计算机与 AI 素养：沿用原「计算机科学」的终端绿 */
  计算机与AI素养: 150,
  历史学: 0,
  /* 芒格 100 模型：走紫罗兰色（与哲 260 / 心理 330 拉开距离，且避让金色画框） */
  思维模型: 285,
  /* 麦肯锡战略思维：深海军蓝，呼应复古徽章配图的藏青底色 */
  麦肯锡战略思维: 212,
  /* 孙子兵法与36计：青铜/军绿的中间带（40 经济 ↔ 150 计算机 之间唯一的空档），
     既贴古兵器的材质，又不会和麦肯锡的藏青、思维模型的紫罗兰撞色 */
  孙子兵法与36计: 72,
  /* ---- 拓展七科（IT-034）：全部落在既有 14 色的空档中点，最小间隔 10° ---- */
  /* 统计学：图表青，贴着社会学 200 的青蓝带外沿 */
  统计学: 190,
  /* 系统论·复杂性：系统青绿，插在计算机绿 150 与统计青 190 之间 */
  '系统论·复杂性': 165,
  /* 创新方法论：紫罗兰，与哲学 260 / 思维模型 285 各让 12° */
  创新方法论: 272,
  /* 管理学：夯土金，落在历史 0 与经济 40 之间，比经济更沉 */
  管理学: 30,
  /* 项目管理：琥珀橙，与管理 30 拉开，读作进度与警示 */
  项目管理: 56,
  /* 传播学：玫红，填心理 330 与历史 0 之间的空档，媒体属性最强 */
  传播学: 345,
  /* 医学：暗红偏暖，红十字语义，靠历史 0 一侧 */
  医学: 10,
}

export function hueOf(discipline: string): number {
  return DISCIPLINE_HUE[discipline] ?? 200
}
