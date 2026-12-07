import { cards } from './index'
import type { CardData } from '../types'

/** 知识点分组（脑图视图的二级分支） */
export interface KnowledgeGroup {
  /** 分类名（category 按「·」前缀合并；无 category 归「核心概念」） */
  name: string
  cards: CardData[]
}

/**
 * 一级分支再收敛表：学科 -> { 原始前缀: 归并后的分支名 }。
 *
 * 判定标准（用户 2026-11-25）：**只有「学科公理式」的分类才允许保持细粒度**。
 * - 思维模型 8 类（通用 / 数理 / 系统 / 物理 / 生物 / 人性 / 微观 / 军事）是报告
 *   给定的模型骨架，本身即学科分类学，不进这张表 —— 每类 5~24 张，不存在碎片。
 * - 麦肯锡 9 类是「书的章节号」（总论 / 问题观 / 维度概念 / 四大原则 / 结构化分析 /
 *   逻辑推理 / 五步法 / 习惯 / 附录图解），平均 3 张一组，读起来碎；按书的三大块
 *   收成 3 组（14 / 8 / 10）。
 * - 心理学原只有 5 张，「社会心理学」单独成组只剩 1 张，曾并回核心概念；
 *   IT-031 扩到 96 张 / 11 类后最小组也有 3 张，已撤掉这条合并。
 * - 孙子兵法与36计 8 类（宏观庙算 / 战术用兵 / 地形行军 / 诡道欺骗 / 杠杆借力 /
 *   消耗打击 / 情报用间 / 逆境应变）是全书骨架式的分类，与思维模型 8 类同理，
 *   保持细粒度不进本表；最小的「地形环境与行军」也有 4 张。
 *
 * 只在这里收分支，不动 cards.json —— 卡面标签仍显示精确章节（如「五步法·第一步」），
 * 脑图只负责读结构。
 */
const GROUP_MERGE: Record<string, Record<string, string>> = {
  麦肯锡战略思维: {
    总论: '结构化思维',
    问题观: '结构化思维',
    维度概念: '结构化思维',
    四大原则: '结构化思维',
    结构化分析: '结构化思维',
    逻辑推理: '结构化思维',
    附录图解: '结构化思维',
    五步法: '五步法',
    习惯: '十个习惯',
  },
}

/**
 * 学科 -> 知识点分组，保持 cards.json 首次出现顺序（即合集原始章节序）。
 * 两级合并：
 * ① 细粒度章节（「五步法·第一步」「习惯·一」）先并到「·」前缀，
 *    避免一卡一组；
 * ② 前缀再按 GROUP_MERGE 收成学科主干分支，保证每组有足够多的知识点。
 */
export function groupsOf(discipline: string): KnowledgeGroup[] {
  const merge = GROUP_MERGE[discipline]
  const map = new Map<string, CardData[]>()
  for (const c of cards) {
    if (c.discipline !== discipline) continue
    const prefix = c.category ? c.category.split('·')[0] : '核心概念'
    const key = merge?.[prefix] ?? prefix
    const arr = map.get(key)
    if (arr) arr.push(c)
    else map.set(key, [c])
  }
  return Array.from(map, ([name, list]) => ({ name, cards: list }))
}
