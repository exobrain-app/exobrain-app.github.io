/** 卡牌数据结构 —— 与 PRD §5 一致 */
export interface CardData {
  /** 唯一标识符，如 psych_001 */
  id: string
  /** 所属学科，如“心理学” */
  discipline: string
  /** 主标题 */
  title: string
  /** 英文标题 */
  title_en: string
  /** 一句话本质概念（科普级） */
  definition: string
  /** 核心解析（机制/结构/延伸思考） */
  core_analysis: string
  /**
   * 生活化案例 + 实际用途。
   * IT-030 起，案例字段拆成「军事案例（原义）」+「生活商用（现实）」两栏，
   * 有此二栏的卡牌不再填本字段；视图层按有无两栏做兼容。
   */
  case_application?: string
  /** 军事案例（原义）：兵法/计谋在战事中的本来用法，用来把概念钉在原意上 */
  case_military?: string
  /** 生活商用案例（现实）：同一原理在现代生活与商业中的对应场景 */
  case_civil?: string
  /** 关联与对比（相关观点、对立面、常见误区） */
  comparison: string
  /** 金句（原文，可空；思维模型类卡牌必备） */
  quote?: string
  /** 金句出处 / 说话人 */
  quote_by?: string
  /** 二级分类（如「数理思维模型」；当前仅存储，供后续分组） */
  category?: string
  /**
   * 金句概要 —— 收起态卡面下方「深灰底白小字」条的内容（一句话点题，建议 ≤22 字）。
   * 缺省时回退到 source（出处引文），保证历史卡牌行为不变。
   */
  summary?: string
  /** 来源（背景出处、代表人物） */
  source: string
  /** 标签数组 */
  tags: string[]
}
