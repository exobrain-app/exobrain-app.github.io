/**
 * 站内导航栈（sessionStorage 持久化）
 *
 * 为什么不能用 document.referrer：
 * 应用是 HashRouter，站内跳转只改 hash，不产生新请求，referrer 永远是「第一次落地」
 * 那个外部来源。用它判断「上一页是不是站内页面」必然出错——用户从首页点进 404 时，
 * referrer 仍然是直接访问时的空值，于是好好一次站内跳转被误判成落地页。
 *
 * 所以自己记一条路径栈：每次路由落点 push 一次，异常页读栈判断来路。
 * 用 sessionStorage 而不是内存：刷新异常页后栈还在，刷新后点「返回上一页」
 * 仍然回到上一个站内页面，而不是退化成「落地页」。
 */

const KEY = 'exobrain.navStack'
/** 栈上限：够回溯即可，避免长时间使用后无限增长 */
const MAX = 24

let stack: string[] = []
let loaded = false

const load = (): string[] => {
  if (loaded) return stack
  loaded = true
  try {
    const raw = sessionStorage.getItem(KEY)
    const arr = raw ? JSON.parse(raw) : []
    stack = Array.isArray(arr) ? arr.filter((s): s is string => typeof s === 'string') : []
  } catch {
    // 隐私模式 / 存储被禁：退化成内存栈，功能不受影响
    stack = []
  }
  return stack
}

const save = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack))
  } catch {
    /* 写不进去就只留内存版，不抛出 */
  }
}

/** 记录一次路由落点。同一路径连续命中（StrictMode 双调用）不重复入栈。 */
export function recordNav(path: string) {
  const s = load()
  if (s[s.length - 1] === path) return
  s.push(path)
  if (s.length > MAX) s.splice(0, s.length - MAX)
  save()
}

/** 异常页自身路径：回溯时跳过，避免「404 → 404」互相返回 */
const isErrorPath = (p: string) => p === '/error'

/**
 * 上一个站内页面；返回 null = 这次是落地页直接进来的（没有站内来路）。
 *
 * 判定完全基于自建栈，不依赖浏览器历史长度——落地页直接打开 /#/404 时，
 * 浏览器历史里可能存在一条外部页面，history.back() 会把人送出去。
 */
export function previousPath(currentPath: string): string | null {
  const s = load()
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i]
    // 跳过异常页自己（当前这条、以及历史里堆叠的其它异常页）
    if (p === currentPath) continue
    if (isErrorPath(p)) continue
    return p
  }
  return null
}
