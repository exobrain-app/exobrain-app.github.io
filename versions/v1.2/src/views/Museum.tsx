import { useEffect, useMemo, useRef, useState } from 'react'
import { cardById, cards, hueOf } from '../data'
import { DISCIPLINE_META, disciplineCount } from '../data/disciplines'
import { groupsOf } from '../data/groups'
import { useElementSize } from '../lib/useElementSize'
import { useSlotWheel } from '../lib/useSlotWheel'
import CardPanel from '../components/CardPanel'
import type { CardData } from '../types'
import './Museum.css'

/**
 * 博物馆视图 —— 首页右上角「博物馆」按钮打开的全库平铺层。
 *
 * 语义：轮盘是「逛展动线」，博物馆是「库房清单」——一次看完全部 1435 张卡。
 * 视觉不进新语言：近黑底 + 极淡经纬网格 + 等宽小字 + 直角发丝边 + 胶片颗粒，
 * 背景（网格 / 月面 / 暗角）直接复用首页那一层，只把轮盘与信息栏淡出。
 *
 * 交互：
 *   · 左侧筛选列 = 原来的轮盘（同一套槽位几何）后面补一格「全部学科」，
 *     滚轮转、点击跳、上下键步进；
 *   · 右侧墙面按学科（全部学科档）或按分类（单学科档）分区平铺，
 *     分区标题吸顶，滚轮/拖拽原生滚动；
 *   · 点瓦片 → 详情卡片从右滑入，墙面与筛选列一起被遮罩失焦。
 */

interface Filter {
  name: string
  en: string
}

/** 第 0 项是「全部学科」——轮盘原来只有学科，博物馆多一个「看全部」的档位 */
const ALL = '全部学科'
const FILTERS: Filter[] = [
  { name: ALL, en: 'ALL DISCIPLINES' },
  ...DISCIPLINE_META.map((d) => ({ name: d.name, en: d.en })),
]
const N = FILTERS.length

/** 学科 -> 卡（模块级算一次：切筛选时不再全表过滤）。
    一次遍历分桶，顺序与 cards.json 原序一致（墙面顺序就是数据顺序）。 */
const BY_DISC = (() => {
  const m = new Map<string, CardData[]>(DISCIPLINE_META.map((d) => [d.name, []]))
  for (const c of cards) m.get(c.discipline)?.push(c)
  return m
})()

interface Section {
  key: string
  name: string
  en?: string
  cards: CardData[]
}

const mod = (n: number, m: number) => ((n % m) + m) % m
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export default function Museum({ onExit }: { onExit: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const wallRef = useRef<HTMLDivElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)

  /** 舞台尺寸（筛选列的几何是算出来的，档位判定必须跟 CSS 用同一组数） */
  const size = useElementSize(rootRef)

  /** 窄屏（手机 / 矮屏）：筛选列换成顶部横滑条，墙面两列 */
  const phone = size.w > 0 && (size.w < 900 || size.h < 560)

  /** 筛选列的行距：18 格要塞进一屏又读得清，比首页轮盘密一档 */
  const GAP = clamp(size.h * 0.074, 38, 62)

  const rail = useSlotWheel(N, railRef, {
    enabled: !phone,
    dragStep: GAP,
  })
  const f = rail.focusIndex
  const filter = FILTERS[f]
  const single = f > 0 ? filter.name : null

  // 分区：全部学科 = 按学科；单学科 = 按一级分类
  const sections = useMemo<Section[]>(() => {
    if (!single) {
      return DISCIPLINE_META.map((d) => ({
        key: d.name,
        name: d.name,
        en: d.en,
        cards: BY_DISC.get(d.name) ?? [],
      }))
    }
    return groupsOf(single).map((g) => ({ key: g.name, name: g.name, cards: g.cards }))
  }, [single])

  const total = single ? disciplineCount[single] ?? 0 : cards.length

  // 详情：选中的卡
  const [selId, setSelId] = useState<string | null>(null)
  useEffect(() => {
    setSelId(null)
    if (wallRef.current) wallRef.current.scrollTop = 0
  }, [f])

  const selCard = cardById(selId)
  /** 卡片所属一级分类（头部面包屑右段）——只在开卡时算一次 */
  const selGroup = useMemo(() => {
    if (!selCard) return undefined
    return groupsOf(selCard.discipline).find((g) => g.cards.some((c) => c.id === selCard.id))?.name
  }, [selCard])

  // ESC：先关卡，再退出博物馆
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (selId) setSelId(null)
      else onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selId, onExit])

  /**
   * 窄屏横滑条：把当前学科滚到中间。
   * 和脑图页同一条纪律 —— 不能用 scrollIntoView（它会连带文档一起滚，
   * overflow:hidden 挡不住程序化滚动），只改这条带子自己的 scrollLeft。
   */
  useEffect(() => {
    if (!phone) return
    const box = chipsRef.current
    const act = box?.querySelector<HTMLElement>('.mu-chip.is-active')
    if (!box || !act) return
    box.scrollTo({
      left: act.offsetLeft - box.clientWidth / 2 + act.clientWidth / 2,
      behavior: 'smooth',
    })
  }, [f, phone])

  // ---- 筛选列几何（照抄首页轮盘的弧线：倾角 + 左 bow，越远越淡） ----
  const half = size.h * 0.52
  const fy = size.h * 0.52
  const fx = size.w * 0.055
  const REACH = Math.min(7.6, Math.max(3, (size.h * 0.5 - 74) / GAP))

  const hue = selCard ? hueOf(selCard.discipline) : single ? hueOf(single) : 200

  return (
    <div
      className={`mu mono${phone ? ' is-phone' : ''}${selCard ? ' is-card' : ''}`}
      ref={rootRef}
      style={{ '--mv-hue': hue } as React.CSSProperties}
    >
      <div className="mu-body">
        {/* 左：筛选列（原来的轮盘 + 「全部学科」） */}
        <div className="mu-rail" ref={railRef} aria-label="学科筛选">
          <div className="mu-rail-label" aria-hidden="true">
            <b>FILTER</b>
            <i />
            <span>筛选</span>
          </div>

          {size.w > 0 &&
            FILTERS.map((it, i) => {
              const s = mod(i + rail.offset + N / 2, N) - N / 2
              const y = s * GAP
              const t = Math.min(1, Math.abs(s) / REACH)
              const rot = clamp((y / size.h) * 54, -26, 26)
              const x = -60 * Math.pow(y / half, 2)
              const active = Math.abs(s) < 0.5
              const count = it.name === ALL ? cards.length : disciplineCount[it.name] ?? 0
              return (
                <button
                  key={it.name}
                  className={`mu-rail-item${active ? ' is-active' : ''}${i === 0 ? ' is-origin' : ''}`}
                  style={{
                    transform: `translate3d(${fx + x}px, ${fy + y}px, 0) rotate(${rot}deg)`,
                    fontSize: `${active ? 22 : 14.5 - t * 1.5}px`,
                    opacity: active ? 1 : Math.max(0, 1 - t * 0.9),
                    pointerEvents: t > 0.92 ? 'none' : undefined,
                  }}
                  onClick={() => rail.focusOn(i)}
                  aria-current={active}
                >
                  {active && <i className="mu-rail-dot" />}
                  {it.name}
                  {active && <span className="mu-rail-count">{count}</span>}
                </button>
              )
            })}
        </div>

        {/* 右：墙面 */}
        <div className="mu-col">
          <header className="mu-head">
            <div className="mu-head-id">
              <span className="mu-head-eyebrow">
                <b>MUSEUM</b>
                <i />
                <span>{filter.en}</span>
              </span>
              <h1 className="mu-head-name">{filter.name}</h1>
            </div>
            <div className="mu-head-count">
              <b>{total}</b>
              <span>知识点</span>
              <i />
              <b>{String(sections.length).padStart(2, '0')}</b>
              <span>{single ? '分类' : '学科'}</span>
            </div>
          </header>

          {/* 窄屏：筛选条改成横滑（竖排轮盘在 375px 宽下没有地方） */}
          {phone && (
            <div className="mu-chips" role="group" aria-label="学科筛选" ref={chipsRef}>
              {FILTERS.map((it, j) => (
                <button
                  key={it.name}
                  className={`mu-chip${j === f ? ' is-active' : ''}${j === 0 ? ' is-origin' : ''}`}
                  aria-pressed={j === f}
                  onClick={() => rail.focusOn(j)}
                >
                  <i aria-hidden="true">{String(j + 1).padStart(2, '0')}</i>
                  <span>{it.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mu-wall" ref={wallRef} key={`wall-${f}`}>
            {sections.map((sec, si) => (
              <section
                className="mu-sec"
                key={sec.key}
                style={{ '--si': Math.min(si, 12) } as React.CSSProperties}
              >
                <h2 className="mu-sec-h">
                  <span className="mu-sec-name">{sec.name}</span>
                  {sec.en && <span className="mu-sec-en">{sec.en}</span>}
                  <i />
                  <b>{String(sec.cards.length).padStart(2, '0')}</b>
                </h2>
                <div className="mu-grid">
                  {sec.cards.map((c) => (
                    <button
                      key={c.id}
                      className={`mu-tile${selId === c.id ? ' is-selected' : ''}`}
                      onClick={(e) => {
                        // 阻止冒泡到 .mu 的「点空白关闭」，否则刚打开就被关掉
                        e.stopPropagation()
                        setSelId(c.id)
                      }}
                    >
                      <i className="mu-tile-code">{c.id.toUpperCase()}</i>
                      <span className="mu-tile-title">{c.title}</span>
                      <span className="mu-tile-meta">
                        {single ? c.category?.split('·')[0] ?? '核心概念' : c.discipline}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>

      {/* 背景失焦：卡片滑入时整层墙面被遮罩糊掉、压暗（不吃滚动，手指只落在遮罩上） */}
      <div
        className={`mu-scrim${selCard ? ' is-on' : ''}`}
        aria-hidden="true"
        onClick={() => setSelId(null)}
      />

      <CardPanel
        card={selCard}
        discipline={selCard?.discipline ?? single ?? ''}
        groupName={selGroup}
        onClose={() => setSelId(null)}
      />

      <footer className="mu-hint">
        {phone ? '左右滑筛选 · 点瓦片看详情 · 再按 ESC 退出' : '滚轮转筛选列 · 点瓦片看详情 · 墙面原生滚动 · ESC 退出'}
      </footer>
    </div>
  )
}
