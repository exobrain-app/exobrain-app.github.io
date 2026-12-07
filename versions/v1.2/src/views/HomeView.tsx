import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { hueOf } from '../data'
import { DISCIPLINE_META, disciplineCount, TOTAL_CARDS, TOTAL_DISCIPLINES } from '../data/disciplines'
import { useElementSize } from '../lib/useElementSize'
import { useSlotWheel } from '../lib/useSlotWheel'
import { playWheelNav } from '../lib/navFx'
import MoonArt from '../components/MoonArt'
import Museum from './Museum'
import './HomeView.css'

/**
 * 初始页：弧形学科轮盘（视觉语言：黑白月球档案，参考 MOON · LUNAR AGE）
 *
 * 只有视觉层是新的：几何、槽位、滚轮与点击行为沿用上一版。
 * 右侧局部月面由 MoonArt 提供（内联 SVG + 噪声滤镜）。
 */

const N = DISCIPLINE_META.length
/** 倾角上限：再往下 readability 优先于几何忠实 */
const TILT_MAX = 38
/** 焦点词条的最大左 bow（弧线最左点与焦点的水平距离） */
const BOW = 120

const mod = (n: number, m: number) => ((n % m) + m) % m
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** 远端衰减的开方缓动：列表读起来有纵深 */
const ease = (t: number) => Math.pow(Math.min(1, Math.max(0, t)), 0.85)

export default function HomeView() {
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  /**
   * 博物馆视图（全库平铺）—— 不换路由：它是首页之上的一层「库房」，
   * 关掉就回到原来的轮盘。换路由会打断轮盘的槽位状态，也没必要让浏览器历史
   * 多一条「博物馆」记录。
   */
  const [museum, setMuseum] = useState(false)

  /** 舞台尺寸（尺寸未变不通知 React，拖窗口时不白重渲染） */
  const size = useElementSize(stageRef)

  /**
   * 窄屏（手机 / 小平板竖屏）：轮盘与信息栏上下叠、行距按舞台高度重算。
   * 判定放在 JS 里，因为槽位几何本来就是算出来的 —— 只用媒体查询会出现
   * 「CSS 已经切了 46/54，JS 还在按 68% 行距排」的错位。
   */
  const phone = size.w > 0 && size.w < 760
  /**
   * 上下叠布局（手机 + 平板竖屏）：轮盘区是**硬边界**——下面紧接着信息卡，
   * 垂出去的词条会被卡片切开留半截残影。所以这一档要比桌面收得更早。
   */
  const stacked = size.w > 0 && size.w < 920
  /** 行距：宽屏固定 0.068h（远条目 ±6.2 时仍在视口内）；窄屏按 9.2 格摊满舞台 */
  const GAP = phone ? clamp(size.h / 9.2, 38, 62) : Math.max(42, size.h * 0.068)
  /** 渲染与衰减的半径：上下布局只有半屏高，±6.2 会垂出舞台、落进信息卡 */
  const REACH = phone
    ? Math.min(4.6, Math.max(2.6, (size.h * 0.5 - 56) / GAP))
    : stacked
      ? Math.min(5.6, (size.h * 0.5 - 40) / GAP)
      : 6.2

  const { offset, focusIndex: idx, focusOn } = useSlotWheel(N, rootRef, {
    dragStep: GAP,
    dragRef: stageRef,
    /* 博物馆层打开时轮盘已经淡出：滚轮要让给墙面滚动，不能被隐藏的轮盘吃掉 */
    enabled: !museum,
  })

  const current = DISCIPLINE_META[idx]

  /**
   * 进入学科：不是直接 navigate，而是先播放跨页转场（lib/navFx）。
   * 起跳点取「焦点词条」的左侧中点 —— 圆从正在读的那一行长出来，
   * 而不是从屏幕中心或按钮上凭空出现；遮罩盖住 9 成时路由才切换，
   * 所以用户看到的是一次「穿过」，不是一次跳页。
   */
  const [leaving, setLeaving] = useState(false)
  const enterDiscipline = () => {
    const rect = rootRef.current
      ?.querySelector<HTMLElement>('.hv-item.is-active')
      ?.getBoundingClientRect()
    const x = rect ? rect.left + 26 : window.innerWidth * 0.38
    const y = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.52

    const started = playWheelNav({
      hue: hueOf(current.name),
      x,
      y,
      discipline: current.name,
      en: current.en,
      count: disciplineCount[current.name],
      navigate: () => navigate(`/view/mind?d=${encodeURIComponent(current.name)}`),
    })
    // 转场已在进行（连点）：不重复起跳
    if (started) setLeaving(true)
  }

  // ---- 几何：纵向等距槽位 + 倾角/左 bow 随位置张开（拟合参考图的弧形词条列） ----
  // 循环环绕：s 折回 [-N/2, N/2)，滚轮无限旋转；折回点在两端透明度≈0 处，视觉上无缝
  // 行距固定：只有 |s| ≤ REACH 的词条会渲染（更远的 opacity 已是 0），
  // 所以学科数增加不会把焦点项挤小，也不会垂出视口。
  // IT-034 曾按 N 摊薄行距，结果 21 学科时字号被压到 0.76 倍，失掉了原来的气势。
  const half = size.h * 0.52
  /** 焦点词条的左缘：宽屏 38%（给右侧信息栏留位），窄屏 16%（上下布局后整列居中偏左） */
  const fx = size.w * (phone ? 0.16 : 0.38)
  const fy = size.h * 0.52
  /** 窄屏的弧线左弓收一档，否则最远端的词条会被屏幕左缘切掉 */
  const bow = phone ? 44 : BOW
  const tiltMax = phone ? 22 : TILT_MAX

  return (
    <div className={`hv${leaving ? ' is-leaving' : ''}${museum ? ' is-museum' : ''}`} ref={rootRef}>
      {leaving && <div className="hv-dim" aria-hidden="true" />}
      <div className="hv-grid" aria-hidden="true" />
      <MoonArt />

      <header className="hv-topbar">
        <div className="hv-brand">
          <img className="hv-brand-logo" src={`${import.meta.env.BASE_URL}exoBrain_logo.png`} alt="exoBrain" width={148} height={22} />
          <span className="hv-brand-meta">
            {TOTAL_CARDS} 卡牌 / {TOTAL_DISCIPLINES} 学科
          </span>
        </div>

        {/* 右上角：博物馆视图开关（全库平铺 ↔ 轮盘） */}
        <div className="hv-actions">
          <button
            className={`hv-museum${museum ? ' is-on' : ''}`}
            onClick={() => setMuseum((v) => !v)}
            aria-pressed={museum}
            title={museum ? '返回学科轮盘' : '在博物馆视图里平铺浏览全部知识点'}
          >
            {museum ? (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M10.5 6H1.5M5 2.5L1.5 6 5 9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                <rect x="1" y="1" width="4.2" height="4.2" />
                <rect x="6.8" y="1" width="4.2" height="4.2" />
                <rect x="1" y="6.8" width="4.2" height="4.2" />
                <rect x="6.8" y="6.8" width="4.2" height="4.2" />
              </svg>
            )}
            <span>{museum ? '返回轮盘' : '博物馆视图'}</span>
          </button>
        </div>
      </header>

      {/* HUD 装饰：取景框角标 / 状态点 / 刻度（纯装饰，不参与交互） */}
      <div className="hv-hud" aria-hidden="true">
        <span className="hv-bracket hv-bracket-tl" />
        <span className="hv-bracket hv-bracket-tr" />
        <div className="hv-hud-tag hv-hud-orbit">
          <i />
          ORBIT
        </div>
        <div className="hv-hud-tag hv-hud-selene">
          SELENE / 局部月面
          <br />
          384 400 KM
        </div>
        <div className="hv-hud-scale">
          <span>+</span>
          <span>−</span>
        </div>
      </div>

      {/* 版权：独立在 HUD 之外 —— 手机档整层 HUD 隐藏，版权仍要留在页脚 */}
      <div className="hv-copyright">© 2026 Sevenwood.L</div>

      <div className="hv-stage" ref={stageRef} aria-label="学科轮盘">
        {size.w > 0 &&
          DISCIPLINE_META.map((d, i) => {
            const s = mod(i + offset + N / 2, N) - N / 2
            const y = s * GAP
            const t = ease(Math.abs(s) / REACH)
            const rot = clamp((y / size.h) * 66, -tiltMax, tiltMax)
            const x = -bow * Math.pow(y / half, 2)
            const active = Math.abs(s) < 0.5
            /**
             * 远端收尾：桌面版的 `1 − t·.88` 在 |s| = REACH 处只降到 0.12（留作远景），
             * 上下叠布局里 0.12 的残影会被下面的信息卡切开。
             * 所以再乘一个 0.9 格宽的收口，让边缘真正归零。
             */
            const edge = stacked ? Math.max(0, Math.min(1, (REACH - Math.abs(s)) / 0.9)) : 1
            return (
              <button
                key={d.name}
                /* is-origin：归档第 01 条。轮盘是循环的，滚一圈还会回到这里，
                   所以在条目上留一个常驻锚点，用户随时能认出「序列的头」。 */
                className={`hv-item${active ? ' is-active' : ''}${i === 0 ? ' is-origin' : ''}`}
                style={{
                  transform: `translate3d(${fx + x}px, ${fy + y}px, 0) rotate(${rot}deg)`,
                  fontSize: `${active ? (phone ? 27 : 30) : 21 - t * 7}px`,
                  opacity: active ? 1 : Math.max(0, 1 - t * 0.88) * edge,
                  pointerEvents: t > 0.9 ? 'none' : undefined,
                }}
                onClick={() => {
                  /* 触屏没有 hover：「再点一次已选中的词条」= 直接进入，
                     不必非要挪到右下角按按钮（窄屏按钮在信息栏底部，够得更远） */
                  if (active && phone) enterDiscipline()
                  else focusOn(i)
                }}
                aria-current={active}
              >
                {active && <i className="hv-item-dot" />}
                {d.name}
                {active && <span className="hv-item-count">{disciplineCount[d.name]}</span>}
              </button>
            )
          })}
        {/* 焦点参考线（微弱，仅提示吸附位置） */}
        <span className="hv-focus-line" style={{ top: fy }} />
      </div>

      <aside className="hv-panel" key={idx}>
        <div className="hv-plate">
          <div className="hv-panel-meta">
            <b>D·{String(idx + 1).padStart(2, '0')}</b>
            <i />
            <span>ARCHIVE / {String(N).padStart(2, '0')}</span>
          </div>
          <h1 className="hv-panel-name">{current.name}</h1>
          {/* 学科名下面的两排字段：上排卡片数、下排英文名 */}
          <div className="hv-fields">
            <p className="hv-fields-count">{disciplineCount[current.name]} CARDS</p>
            <p className="hv-fields-en">{current.en}</p>
          </div>
          <p className="hv-panel-intro">{current.intro}</p>
          <button className="hv-enter" onClick={enterDiscipline}>
            进入学科
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </aside>

      <footer className="hv-hint">滚轮旋转 · 点击词条选中 · ↑↓ 步进</footer>

      {/* 博物馆层：只在打开时挂载（1435 张瓦片不要常驻） */}
      {museum && <Museum onExit={() => setMuseum(false)} />}

    </div>
  )
}
