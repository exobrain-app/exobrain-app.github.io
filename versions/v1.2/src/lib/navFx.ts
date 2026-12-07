/**
 * 轮盘 → 脑图 的跨页转场（IRIS 覆盖式交接）
 *
 * 为什么放在模块级：
 * 转场横跨两个路由组件 —— 起点在 HomeView（点击那一刻），落点在 MindView（挂载之后）。
 * HomeView 在 navigate 后立刻卸载，任何挂在它身上的定时器/setState 都会失效，
 * 所以状态机与时间轴只能放在路由之外（模块单例），由 <NavFx /> 这个常驻组件订阅渲染。
 *
 * 时间轴（总 780ms，见 TS 常量）：
 *   0    点击 → 圆从焦点词条处扩张（cover）
 *   230  遮罩已覆盖约 9 成 → navigate（用户看不到硬切）
 *   330  遮罩整体淡出（reveal）
 *   780  卸载遮罩，回到 idle
 */

export type NavPhase = 'idle' | 'cover' | 'reveal'

export interface NavFxState {
  phase: NavPhase
  /** 每次播放递增：作为 React key，保证连续两次导航不会复用旧节点 */
  key: number
  hue: number
  /** 起点（点击处屏幕坐标）与覆盖全屏所需半径 */
  x: number
  y: number
  r: number
  discipline: string
  en: string
  count: number
}

const IDLE: NavFxState = {
  phase: 'idle',
  key: 0,
  hue: 220,
  x: 0,
  y: 0,
  r: 1200,
  discipline: '',
  en: '',
  count: 0,
}

let state: NavFxState = IDLE
const subs = new Set<() => void>()
const emit = () => subs.forEach((fn) => fn())

export function subscribeNavFx(fn: () => void) {
  subs.add(fn)
  return () => {
    subs.delete(fn)
  }
}

export const getNavFx = () => state

/** 时间常量：改这里就能整体调快调慢（须与 components/NavFx.css 的动画时长对齐） */
export const NAVFX = {
  /** 圆扩张到铺满：420ms 才看得出「扩散」，再短就变成闪一下黑 */
  cover: 420,
  /** 何时真正切路由（须早于 cover 结束，遮罩已盖住大半） */
  nav: 290,
  /** 何时开始淡出遮罩 */
  reveal: 480,
  /** 何时彻底卸载 */
  end: 930,
  /** 遮罩淡出的持续时长（传给 CSS，保证与 end 对得上） */
  fade: 430,
}

let timers: number[] = []
let startedAt = 0
const clearTimers = () => {
  timers.forEach((t) => window.clearTimeout(t))
  timers = []
}

/**
 * 「刚刚是从轮盘转场过来的」判定。
 *
 * 刻意做成幂等的时间戳查询，而不是一次性的 consume：
 * StrictMode 下组件函数/惰性初始化会被调用两次，消费式标记第二次就会变成 false，
 * 导致入场延迟时有时无；时间戳查询无论问几次都是同一答案。
 */
let enterAt = 0
export function wheelEnteredRecently(windowMs = 1200) {
  return enterAt > 0 && performance.now() - enterAt < windowMs
}

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export interface WheelNavOptions {
  hue: number
  x: number
  y: number
  discipline: string
  en: string
  count: number
  /** 真正执行路由跳转（由调用方传入 navigate） */
  navigate: () => void
}

/**
 * 播放「轮盘 → 学科」转场并执行跳转。
 * 返回 false 表示正在转场中（调用方可据此忽略重复点击）。
 */
export function playWheelNav(o: WheelNavOptions): boolean {
  if (state.phase !== 'idle') {
    // 揭开阶段已经把交互交还给用户了，这时再点「进入」必须能立刻重播，
    // 否则会有一段「点了没反应」的死区（上一条转场还没收尾）。
    if (state.phase === 'reveal') {
      clearTimers()
    } else if (performance.now() - startedAt < NAVFX.end + 1200) {
      // 扩张阶段：多半是连点，忽略，避免把时间轴叠乱
      return false
    } else {
      // 兜底：标签页被挂起过、定时器被节流丢掉时，别让 phase 永久卡在 cover
      clearTimers()
    }
  }

  // 关闭动效偏好：不做遮挡，直接跳，但保留 MindView 自身的入场
  if (prefersReduced()) {
    o.navigate()
    return true
  }

  clearTimers()
  startedAt = performance.now()

  const vw = window.innerWidth
  const vh = window.innerHeight
  const { x, y } = o
  // 覆盖全屏所需半径 = 起点到最远角的距离
  const r =
    Math.max(
      Math.hypot(x, y),
      Math.hypot(vw - x, y),
      Math.hypot(x, vh - y),
      Math.hypot(vw - x, vh - y),
    ) + 24

  state = {
    phase: 'cover',
    key: state.key + 1,
    hue: o.hue,
    x,
    y,
    r,
    discipline: o.discipline,
    en: o.en,
    count: o.count,
  }
  emit()

  timers.push(
    window.setTimeout(() => {
      // 路由切换放在遮罩之下，视觉上是一次「穿过」而不是一次跳页
      enterAt = performance.now()
      o.navigate()
    }, NAVFX.nav),
  )
  timers.push(
    window.setTimeout(() => {
      if (state.phase === 'idle') return
      state = { ...state, phase: 'reveal' }
      emit()
    }, NAVFX.reveal),
  )
  timers.push(
    window.setTimeout(() => {
      state = { ...IDLE, key: state.key }
      emit()
    }, NAVFX.end),
  )

  return true
}
