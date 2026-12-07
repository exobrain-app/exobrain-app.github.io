import { useEffect, useRef, useState, type RefObject } from 'react'

/**
 * 槽位滚轮 hook —— HomeView 学科轮盘与 MindView 知识点轮盘共用。
 *
 * 模型：N 个条目等距分布在纵向槽位上，offset 为连续槽位偏移（焦点 = offset 整数点）。
 * - 滚轮：deltaY 换算槽位（向下滚 = 焦点前进），停手 SNAP_DELAY 后吸附最近整数槽
 * - 触屏拖拽（dragStep）：手指上下拖 = 轨道跟手，抬手按甩动速度补几格再吸附
 * - 键盘：↑/↓（可选，enableKeys=false 时关闭，如详情面板占焦时）
 * - 点击：focusOn(i) 走最近一圈（mod 循环，无限旋转）
 * - 动画：rAF lerp 收敛；prefers-reduced-motion 直接跳变
 * - 数据变换：resetKey 变化时归零（如切换分类）；initialIndex 用于深链初始焦点
 *
 * IT-040：窄屏（手机 / 平板竖屏）整块换成「原生滚动列表」，
 * 此时用 `enabled: false` 把滚轮与键盘一起摘掉 —— 否则 stage 上的
 * preventDefault 会吃掉触控板与触摸的滚动。拖拽是独立的开关，
 * 只有轮盘页（HomeView）需要：脑图页的胶囊列与知识点列是点击式。
 */
export function useSlotWheel(
  count: number,
  ref: RefObject<HTMLElement | null>,
  opts: {
    resetKey?: unknown
    enableKeys?: boolean
    enabled?: boolean
    /** 每格对应的像素步距；给了才启用触屏拖拽 */
    dragStep?: number
    /** 拖拽手势的落点（默认与滚轮同一个 ref）：轮盘页只让「轮盘」可拖，信息栏不响应 */
    dragRef?: RefObject<HTMLElement | null>
    initialIndex?: number
  } = {},
) {
  const targetRef = useRef(0)
  const offsetRef = useRef(0)
  const snapTimer = useRef(0)
  const first = useRef(true)
  const reduced = useRef(
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [offset, setOffset] = useState(0)

  // 初次挂载：落到 initialIndex；后续 resetKey 变化：归零
  useEffect(() => {
    if (first.current) {
      first.current = false
      const start = -(opts.initialIndex ?? 0)
      targetRef.current = start
      offsetRef.current = start
      setOffset(start)
      return
    }
    targetRef.current = 0
    offsetRef.current = 0
    setOffset(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.resetKey])

  /**
   * 弹簧：offset 向 target 收敛。
   *
   * **收敛即停帧**：早先的实现是 tick 无条件续帧 —— 空闲时也永远挂着一条
   * rAF 回调（首页 / 脑图 / 博物馆各一条）。虽然 gap 为 0 时不 setState，
   * 但每帧仍要进一次 JS，笔记本与手机上就是纯耗电。改成「只在目标变了时
   * 唤醒（kick），停稳后自动熄火」：舞台静止时零调度。
   */
  const rafRef = useRef(0)
  const tickRef = useRef<() => void>(() => {})

  useEffect(() => {
    const tick = () => {
      const gap = targetRef.current - offsetRef.current
      if (Math.abs(gap) > 0.01) {
        offsetRef.current += reduced.current ? gap : gap * 0.13
        setOffset(offsetRef.current)
        rafRef.current = requestAnimationFrame(tick)
      } else {
        // 归位：把残差吃干净，下一次唤醒时位置是精确整数
        if (gap !== 0) {
          offsetRef.current = targetRef.current
          setOffset(offsetRef.current)
        }
        rafRef.current = 0
      }
    }
    tickRef.current = tick
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  /** 唤醒弹簧（只在写 targetRef 之后调用；已在跑就不重复排队） */
  const kick = () => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(tickRef.current)
  }

  // 滚轮：非 passive 阻止页面滚动；停手后吸附
  useEffect(() => {
    if (opts.enabled === false) return
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // 方向：向下滚（deltaY>0）= 让条目向上走、焦点前进到下一条
      // （槽位 s = i + offset，所以 offset 要递减）
      targetRef.current -= e.deltaY * 0.0042
      kick()
      window.clearTimeout(snapTimer.current)
      snapTimer.current = window.setTimeout(() => {
        targetRef.current = Math.round(targetRef.current)
        kick()
      }, 160)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.clearTimeout(snapTimer.current)
    }
  }, [ref, opts.enabled])

  /**
   * 触屏拖拽：与滚轮写同一组 ref，手感却是「轨道跟手」——
   * 手指下滑 = 内容下移 = 焦点后退（offset 增大）。抬手先按最近 3 帧的
   * 速度补一小段惯性，再吸附到整数槽；位移超过 8px 时吞掉随后的 click，
   * 避免拖完手指恰好停在某一行上，把它误选中。
   */
  useEffect(() => {
    const step = opts.dragStep
    if (!step) return
    const el = opts.dragRef?.current ?? ref.current
    if (!el) return

    let dragging = false
    let lastY = 0
    let moved = 0
    let vel = 0
    let lastT = 0
    /**
     * 「拖完那一下的 click 不算点击」的截止时间。
     * 不能用一个布尔/计数器：拖完抬手若没派发 click（手指停在空白处），
     * 标记会一直挂着，把**下一次**真正的点击也吞掉（实测：拖过之后
     * 再点学科词条，进不去学科）。所以只封 350ms 的窗口。
     */
    let suppressUntil = 0

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return
      dragging = true
      lastY = e.clientY
      moved = 0
      vel = 0
      lastT = performance.now()
      window.clearTimeout(snapTimer.current)
    }

    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      const dy = e.clientY - lastY
      lastY = e.clientY
      const now = performance.now()
      const dt = Math.max(8, now - lastT)
      lastT = now
      // 像素 → 槽位；单帧位移封顶，免得快速甩动把轨道甩出几圈
      const delta = dy / step
      targetRef.current += delta
      offsetRef.current += delta
      vel = vel * 0.72 + (delta / dt) * 0.28
      moved += Math.abs(dy)
      setOffset(offsetRef.current)
    }

    const onUp = () => {
      if (!dragging) return
      dragging = false
      if (moved > 8) suppressUntil = performance.now() + 350
      // 惯性：每秒槽位 × 0.12s 的余量，再吸附
      const flick = vel * 120
      targetRef.current = Math.round(targetRef.current + Math.max(-3, Math.min(3, flick)))
      offsetRef.current = targetRef.current
      setOffset(offsetRef.current)
      kick()
    }

    // 拖过就别再触发 click（按钮的 onClick 在 pointerup 之后派发）
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressUntil) {
        e.stopPropagation()
        e.preventDefault()
      }
    }

    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('click', onClickCapture, true)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('click', onClickCapture, true)
    }
  }, [ref, opts.dragStep, opts.dragRef])

  // 键盘 ↑/↓ 步进
  useEffect(() => {
    if (opts.enableKeys === false || opts.enabled === false) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      targetRef.current += e.key === 'ArrowDown' ? -1 : 1
      kick()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [opts.enableKeys, opts.enabled])

  const focusIndex = count > 0 ? mod(Math.round(-offset), count) : 0

  /** 点击第 i 项：走最近一圈使其落回焦点 */
  const focusOn = (i: number) => {
    if (!count) return
    const k = Math.round((offsetRef.current + i) / count)
    window.clearTimeout(snapTimer.current)
    targetRef.current = -i + k * count
    kick()
  }

  return { offset, focusIndex, focusOn }
}

const mod = (n: number, m: number) => ((n % m) + m) % m
