import { useEffect, useState, type RefObject } from 'react'

/**
 * 元素尺寸（CSS 像素）—— 三个视图共用的舞台读数。
 *
 * 为什么不用「直接 setSize(新对象)」：
 * ResizeObserver 在拖窗口 / 软键盘弹出 / 缩放时可能每帧都回调，
 * 而回调节流到「尺寸真的变了」才通知 React。否则每帧一次 setState
 * 会把整棵子树（17 个轮盘条目、1435 块瓦片、整列扇出曲线）白重渲染一遍，
 * 尺寸却分毫未变 —— 这是拖窗口时掉帧的主因。
 */
export function useElementSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      // 返回同一个对象 → React 用 Object.is 命中 bail-out，不触发重渲染
      setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    }
    const ro = new ResizeObserver(read)
    ro.observe(el)
    read()
    return () => ro.disconnect()
  }, [ref])

  return size
}
