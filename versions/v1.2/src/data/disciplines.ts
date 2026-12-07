import { cards } from './index'

/** 学科元信息 —— 初始页轮盘右侧信息栏取数（PRD §2.3：视图层只从 data 取数） */
export interface DisciplineMeta {
  /** 学科中文名（与 CardData.discipline 对齐） */
  name: string
  /** 英文小字 */
  en: string
  /** 一句话简介（≤ 40 字，初始页信息栏展示） */
  intro: string
}

/**
 * 轮盘顺序（17 学科）。
 * 前三位是方法论主科（思维模型 / 麦肯锡 / 兵法），其后按
 * 「工具 → 系统 → 组织 → 人文」排列；新增学科都插在语义最近的
 * 邻位，不推翻既有顺序，避免熟悉感被打断。
 *
 * 2026-12-06：卡数 < 5 的四个学科（数学 / 物理学 / 生物学 / 语言学）已并入近邻学科，
 * 见 iterations/IT-042-瘦身学科.md。
 */
export const DISCIPLINE_META: DisciplineMeta[] = [
  { name: '思维模型', en: 'Mental Models', intro: '芒格推崇的多元思维格栅——用一百余个跨学科模型武装日常决策。' },
  { name: '麦肯锡战略思维', en: 'McKinsey Strategy', intro: '从金字塔原理到 7S 框架，顾问式结构化思考与表达的完整方法论。' },
  { name: '孙子兵法与36计', en: 'Sun Tzu & 36 Stratagems', intro: '十三篇庙算配三十六计权谋：从先胜后战到诡道借力的东方博弈手册。' },
  { name: '心理学', en: 'Psychology', intro: '读懂行为背后的机制：认知偏差、情绪与决策心理的科普切片。' },
  { name: '计算机与AI素养', en: 'Computer & AI Literacy', intro: '算法、系统与大模型：既懂机器怎么算，也懂怎么把 AI 用对。' },
  { name: '经济学', en: 'Economics', intro: '稀缺、成本与激励：解释人类交换行为的最简框架。' },
  { name: '逻辑学', en: 'Logic', intro: '从三段论到哥德尔：如何分辨一个论证是真的成立，还是只是听起来成立。' },
  { name: '统计学', en: 'Statistics', intro: '从抽样到因果推断：让数字说话，也让你听出数字在撒谎。' },
  { name: '系统论·复杂性', en: 'Systems & Complexity', intro: '反馈、涌现与杠杆点：看懂复杂系统为什么这样运转。' },
  { name: '创新方法论', en: 'Innovation Methods', intro: '从 TRIZ 到设计思维：把灵感变成可验证的新东西。' },
  { name: '管理学', en: 'Management', intro: '从泰勒到德鲁克：组织、战略与执行的可复用方法。' },
  { name: '项目管理', en: 'Project Management', intro: '把事按时交付：WBS、关键路径、挣值与风险的具体手艺。' },
  { name: '社会学', en: 'Sociology', intro: '个体之上的结构力量：群体、制度与社会运行的观察透镜。' },
  { name: '哲学', en: 'Philosophy', intro: '对根本问题的不断追问：存在、知识与价值的思维体操。' },
  { name: '传播学', en: 'Communication', intro: '谁对谁说了什么、效果如何：传播机制与写作表达的合用工具箱。' },
  { name: '医学', en: 'Medicine', intro: '看懂医疗而不学医：检查、用药、急救与健康决策的常识。' },
  { name: '历史学', en: 'History', intro: '在时间纵深中理解现在：文明的兴衰与选择的回响。' },
]

/** 学科 -> 卡数（从 cards 实时统计，新增卡牌自动反映） */
export const disciplineCount: Record<string, number> = (() => {
  // 一次遍历分桶，而不是 17 个学科各扫一遍全表
  const n: Record<string, number> = Object.fromEntries(DISCIPLINE_META.map((d) => [d.name, 0]))
  for (const c of cards) if (Object.prototype.hasOwnProperty.call(n, c.discipline)) n[c.discipline] += 1
  return n
})()

/** 全库规模（初始页角落标注） */
export const TOTAL_CARDS = cards.length
export const TOTAL_DISCIPLINES = DISCIPLINE_META.length
