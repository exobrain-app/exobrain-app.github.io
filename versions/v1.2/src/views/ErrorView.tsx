import { useLocation, useNavigate } from 'react-router-dom'
import MoonArt from '../components/MoonArt'
import { previousPath } from '../lib/navHistory'
// 复用首页的全部视觉底层：.hv 容器（背景 / 网格变量 / 颗粒 / 暗角 / 字体）、
// 顶栏、HUD 角标、版权落款、月面 —— 异常页不另起一套配方，只改布局方向。
import './HomeView.css'
import './ErrorView.css'

/**
 * 异常状态页（404 找不到 / 500 渲染失败）
 *
 * 视觉与首页同源：左缘局部月面、右缘说明板，黑底 + 网格 + 颗粒 + 等宽小字。
 * 与首页唯一的差异是左右对调 —— 首页是「左轮盘 + 右月面」，异常页没有轮盘，
 * 把月面挪到左缘填补重心，说明板落在右侧原来的位置。
 *
 * 回退链接二选一（见 lib/navHistory）：站内跳转过来 → 「返回上一页」；
 * 落地页直接打开 → 「回到首页」。不做成两个都显示，避免用户在一堆出口间犹豫。
 */

type Kind = 'notfound' | 'error'

interface Copy {
  code: string
  meta: string
  tag: string
  en: string
  title: string
  body: string
}

const COPY: Record<Kind, Copy> = {
  notfound: {
    code: '404',
    meta: 'ERR·404',
    tag: 'ARCHIVE / MISSING',
    en: 'PAGE NOT FOUND',
    title: '这一页不在档案里',
    body: '地址可能已经失效，或者从来没有存在过。旧版视图的链接已经下线。',
  },
  error: {
    code: '500',
    meta: 'ERR·500',
    tag: 'SIGNAL / LOST',
    en: 'RENDER FAILED',
    title: '页面没能渲染出来',
    body: '渲染过程中出了点问题。刷新一下通常能恢复。',
  },
}

interface ErrorViewProps {
  kind?: Kind
  /** 崩溃兜底时由 ErrorBoundary 注入：离开错误页前先复位边界状态 */
  onRecover?: () => void
}

export default function ErrorView({ kind = 'notfound', onRecover }: ErrorViewProps) {
  const navigate = useNavigate()
  const loc = useLocation()
  const c = COPY[kind]

  /** 上一页为 null = 落地页进入，此时唯一出口是首页 */
  const prev = previousPath(loc.pathname + loc.search)

  const go = (to: string) => {
    // 先换路由再复位边界：两者在同一事件里被批处理合并成一次渲染，
    // 不会出现「先重挂旧路由崩溃一次、再跳走」的闪帧。
    navigate(to, { replace: true })
    onRecover?.()
  }

  return (
    <div className="hv ev">
      <div className="hv-grid" aria-hidden="true" />
      <MoonArt />

      <header className="hv-topbar">
        <div className="hv-brand">
          <img
            className="hv-brand-logo"
            src={`${import.meta.env.BASE_URL}exoBrain_logo.png`}
            alt="exoBrain"
            width={148}
            height={22}
          />
          <span className="hv-brand-meta">{c.en}</span>
        </div>
      </header>

      {/* HUD 装饰：只留左上取景括号。首页那对左右括号是框住「轮盘 ↔ 月面」的构图，
          异常页说明板已经右贴到 6vw，右上括号会正好落在板框上，反而读成两道重边 */}
      <div className="hv-hud" aria-hidden="true">
        <span className="hv-bracket hv-bracket-tl" />
      </div>

      <div className="hv-copyright">© 2026 Sevenwood.L</div>

      <aside className="hv-panel">
        <div className="hv-plate">
          <div className="hv-panel-meta">
            <b>{c.meta}</b>
            <i />
            <span>{c.tag}</span>
          </div>

          <h1 className="hv-panel-name ev-code">{c.code}</h1>
          <p className="ev-title">{c.title}</p>
          <p className="hv-panel-intro">{c.body}</p>

          <button className="hv-enter" onClick={() => go(prev ?? '/')}>
            {prev ? '返回上一页' : '回到首页'}
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              {prev ? (
                <path
                  d="M13 8H3M7 4L3 8l4 4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M3 8h10M9 4l4 4-4 4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>
          </button>
        </div>
      </aside>
    </div>
  )
}
