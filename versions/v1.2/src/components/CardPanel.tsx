import { useEffect, useRef, useState } from 'react'
import type { CardData } from '../types'
import { SEARCH_ENGINES, SEARCH_ICONS, searchQuery } from '../lib/searchEngines'

/**
 * 详情卡片 —— 从脑图视图（IT-039 / IT-043 / IT-038 版式）抽出来的共用组件。
 *
 * 两个调用方：
 *   · `MindView`：点知识点叶子 / 深链 ?card= 打开，浮在扇出列右侧
 *   · `Museum`：点博物馆墙上的瓦片打开，浮在被失焦的墙面上
 *
 * 位置、宽度、滑入方向全部交给 CSS（`.mv-panel` 系列在 MindView.css 里），
 * 组件只负责「内容 + 自绘滚动条 + 关闭」，这样两处的卡片一定是同一张脸。
 */

const paragraphs = (s: string) => s.split(/\n+/).filter(Boolean)

interface Props {
  /** 空 = 关闭态（面板仍然挂着，靠 `.is-open` 做滑入/滑出） */
  card: CardData | null
  /** 头部面包屑左段：学科名 */
  discipline: string
  /** 头部面包屑右段：一级分类（缺省只显示学科） */
  groupName?: string
  onClose: () => void
}

export default function CardPanel({ card, discipline, groupName, onClose }: Props) {
  /**
   * 滚动条：默认隐藏（不滚动时不占视觉），滚动中淡入，停手 620ms 后淡出；
   * 换一张卡时回到默认隐藏。浏览器原生滚动条两端表现不一致，这里用一条自绘的 HUD 细杆。
   */
  const scrollRef = useRef<HTMLDivElement>(null)
  const hideBarTimer = useRef<number | undefined>(undefined)
  const [bar, setBar] = useState({ top: 0, h: 0 })
  const [barActive, setBarActive] = useState(false)

  const syncBar = () => {
    const el = scrollRef.current
    if (!el) return
    const sh = el.scrollHeight
    const ch = el.clientHeight
    // 内容装得下就不画杆
    if (sh <= ch + 4) {
      setBar({ top: 0, h: 0 })
      return
    }
    setBar({ top: (el.scrollTop / sh) * 100, h: (ch / sh) * 100 })
  }

  const onPanelScroll = () => {
    syncBar()
    setBarActive(true)
    if (hideBarTimer.current) window.clearTimeout(hideBarTimer.current)
    hideBarTimer.current = window.setTimeout(() => setBarActive(false), 620)
  }

  useEffect(() => {
    if (!card) return
    // 换卡复位：默认隐藏，只同步杆的几何位置
    setBarActive(false)
    if (hideBarTimer.current) window.clearTimeout(hideBarTimer.current)
    const id = requestAnimationFrame(syncBar)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id])

  useEffect(
    () => () => {
      if (hideBarTimer.current) window.clearTimeout(hideBarTimer.current)
    },
    [],
  )

  // 外链检索词：优先英文标题（维基/Google 命中率高），缺省回退中文
  const searchQ = card ? searchQuery(card.title_en, card.title) : ''

  return (
    <aside className={`mv-panel${card ? ' is-open' : ''}`} aria-hidden={!card}>
      {card && (
        <div className="mv-panel-body" key={card.id}>
          <div className="mv-panel-scrollwrap">
            <div className="mv-panel-scroll" ref={scrollRef} onScroll={onPanelScroll}>
              <div className="mv-panel-head">
                {/* 学科色竖轨（呼应一级胶囊左缘那条 2px 轨道） */}
                <i className="mv-panel-rail" />
                <span className="mv-panel-head-label">
                  {discipline}
                  {groupName && <i />}
                  {groupName}
                </span>
                <button className="mv-panel-close" onClick={onClose} aria-label="关闭详情">
                  <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              <h2 className="mv-panel-title">{card.title}</h2>
              <p className="mv-panel-title-en">{card.title_en}</p>

              {/* 标签：整张卡片的身份标记，不是「概念」这一节的正文 */}
              {card.tags.length > 0 && (
                <div className="mv-tags">
                  {card.tags.map((t) => (
                    <span key={t} className="mv-hashtag">
                      <i aria-hidden="true">#</i>
                      {t}
                    </span>
                  ))}
                </div>
              )}

              <div className="mv-meta">
                <div className="mv-badges">
                  <span className="mv-badge">
                    <em>编号</em>
                    {card.id.split('_')[1]}
                  </span>
                </div>

                {/* 外部检索：wiki / bing / google / 知乎 / 百度，纯图标（title 与 aria-label 给全称） */}
                <div className="mv-links">
                  {SEARCH_ENGINES.map((s) => (
                    <a
                      key={s.icon}
                      className="mv-link"
                      href={s.url(searchQ)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={s.label}
                      title={`在 ${s.label} 搜索「${card.title}」`}
                    >
                      {SEARCH_ICONS[s.icon]}
                    </a>
                  ))}
                </div>
              </div>

              <div className="mv-info-box">
                <p>{card.summary ?? card.source}</p>
              </div>

              <section className="mv-sec">
                <h3 className="mv-sec-h">
                  <i className="mv-sec-idx">01</i>
                  概念
                  <i className="mv-sec-rule" />
                </h3>
                {paragraphs(card.definition).map((t, i) => <p key={i}>{t}</p>)}
              </section>
              <section className="mv-sec">
                <h3 className="mv-sec-h">
                  <i className="mv-sec-idx">02</i>
                  核心解析
                  <i className="mv-sec-rule" />
                </h3>
                {paragraphs(card.core_analysis).map((t, i) => <p key={i}>{t}</p>)}
              </section>
              {card.case_military || card.case_civil ? (
                <>
                  {card.case_military && (
                    <section className="mv-sec">
                      <h3 className="mv-sec-h">
                        <i className="mv-sec-idx">03</i>
                        军事案例
                        <span className="mv-sec-tag">原义</span>
                        <i className="mv-sec-rule" />
                      </h3>
                      {paragraphs(card.case_military).map((t, i) => <p key={i}>{t}</p>)}
                    </section>
                  )}
                  {card.case_civil && (
                    <section className="mv-sec">
                      <h3 className="mv-sec-h">
                        <i className="mv-sec-idx">04</i>
                        生活商用
                        <span className="mv-sec-tag">现实</span>
                        <i className="mv-sec-rule" />
                      </h3>
                      {paragraphs(card.case_civil).map((t, i) => <p key={i}>{t}</p>)}
                    </section>
                  )}
                </>
              ) : (
                <section className="mv-sec">
                  <h3 className="mv-sec-h">
                    <i className="mv-sec-idx">03</i>
                    案例与应用
                    <i className="mv-sec-rule" />
                  </h3>
                  {paragraphs(card.case_application ?? card.source).map((t, i) => <p key={i}>{t}</p>)}
                </section>
              )}
              <section className="mv-sec">
                <h3 className="mv-sec-h">
                  <i className="mv-sec-idx">{card.case_military || card.case_civil ? '05' : '04'}</i>
                  关联与对比
                  <i className="mv-sec-rule" />
                </h3>
                {paragraphs(card.comparison).map((t, i) => <p key={i}>{t}</p>)}
              </section>

              {card.quote && (
                <div className="mv-quote-box">
                  <p>{card.quote}</p>
                  {card.quote_by && <cite>{card.quote_by}</cite>}
                </div>
              )}

              <div className="mv-panel-foot">
                <p className="mv-panel-source">来源 · {card.source}</p>
              </div>
            </div>

            {/* 自绘滚动条：默认隐藏，滚动时淡入、停手后淡出；内容装得下时整条不渲染 */}
            <div
              className={`mv-scrollbar${barActive ? ' is-active' : ''}`}
              aria-hidden="true"
              style={bar.h > 0 ? undefined : { display: 'none' }}
            >
              <i style={{ top: `${bar.top}%`, height: `${bar.h}%` }} />
            </div>
          </div>
        </div>
      )}
      {/* 四角取景框：从初始页 HUD 借来的直角语言 */}
      <div className="mono-corners" aria-hidden="true">
        <i /><i /><i /><i />
      </div>
    </aside>
  )
}
