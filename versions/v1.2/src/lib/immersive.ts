/**
 * 全屏（沉浸）能力探测与切换。
 *
 * 事实基线（决定了这里的每一处分支）：
 * - Android Chrome / Firefox、桌面浏览器、iPadOS 16.4+：支持标准 Fullscreen API，
 *   调用后浏览器工具栏与系统状态栏一起收起，页面铺满整块屏幕。
 * - **iPhone 上的 Safari（以及 iOS 上所有第三方浏览器内核）没有 DOM 全屏 API**：
 *   `document.documentElement.requestFullscreen` 不存在，只有 <video> 能全屏。
 *   iPhone 上唯一能达到「无地址栏、无工具栏、状态栏叠在页面上」的形态是
 *   PWA —— 添加到主屏幕，用 manifest 的 display=standalone 启动。
 * - 微信 / QQ / 微博等应用内浏览器：宿主是原生 App 的 webview，网页无法隐藏它的外壳，
 *   只能引导用户在系统浏览器打开。
 *
 * 所以这里的策略是：支持就直接进，不支持就把「唯一可行的那条路」说清楚，不放假按钮。
 */

type FsDocument = Document & {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}

/** 已经是「装到主屏幕」的 PWA 形态：iOS 走 navigator.standalone，其余看 display-mode */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true
  const mq = window.matchMedia
  if (typeof mq !== 'function') return false
  return mq('(display-mode: standalone)').matches || mq('(display-mode: fullscreen)').matches
}

/** 当前是否处于（或刚退出）全屏 */
export function isFullscreen(): boolean {
  const d = document as FsDocument
  return Boolean(d.fullscreenElement ?? d.webkitFullscreenElement)
}

/** 能不能进全屏：三个条件缺一不可（策略允许 / 元素上有方法可调） */
export function canFullscreen(): boolean {
  if (typeof document === 'undefined') return false
  const d = document as FsDocument
  if (d.fullscreenEnabled === false || d.webkitFullscreenEnabled === false) return false
  const el = document.documentElement as FsElement
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'
}

/**
 * 进入全屏。必须在用户手势的同步调用栈里触发，否则浏览器以 NotAllowedError 拒绝，
 * 因此这里不在 Promise 之后、也不在 setTimeout 里被调用。
 */
export async function enterFullscreen(): Promise<boolean> {
  const el = document.documentElement as FsElement
  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen({ navigationUI: 'hide' })
      return true
    }
    if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen()
      return true
    }
  } catch {
    /* 被策略拒绝或用户中途取消：静默失败，交给 UI 保持原状 */
  }
  return false
}

export async function exitFullscreen(): Promise<void> {
  const d = document as FsDocument
  try {
    if (typeof d.exitFullscreen === 'function') await d.exitFullscreen()
    else if (typeof d.webkitExitFullscreen === 'function') await d.webkitExitFullscreen()
  } catch {
    /* 同上 */
  }
}

/** 订阅全屏状态变化（含 WebKit 前缀事件），返回退订函数 */
export function onFullscreenChange(cb: (active: boolean) => void): () => void {
  const handler = () => cb(isFullscreen())
  document.addEventListener('fullscreenchange', handler)
  document.addEventListener('webkitfullscreenchange', handler)
  return () => {
    document.removeEventListener('fullscreenchange', handler)
    document.removeEventListener('webkitfullscreenchange', handler)
  }
}

/** 是否跑在应用内浏览器里（这类宿主永远无法全屏，只能引导跳系统浏览器） */
export function inAppBrowser(): string | null {
  const ua = navigator.userAgent
  if (/MicroMessenger/i.test(ua)) return '微信'
  if (/QQ\//i.test(ua)) return 'QQ'
  if (/Weibo/i.test(ua)) return '微博'
  if (/AlipayClient/i.test(ua)) return '支付宝'
  if (/DingTalk/i.test(ua)) return '钉钉'
  return null
}

/** 用户上次是否主动选了全屏（用于下次打开时的手势续投） */
const PREF_KEY = 'exobrain:immersive'

export function readPref(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === '1'
  } catch {
    return false
  }
}

export function writePref(on: boolean): void {
  try {
    if (on) localStorage.setItem(PREF_KEY, '1')
    else localStorage.removeItem(PREF_KEY)
  } catch {
    /* 隐私模式下 localStorage 不可写，忽略即可 */
  }
}
