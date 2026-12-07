/* ============================================================
   MindScene.tsx —— 脑图页右侧的线框地形（IT-035）
   ------------------------------------------------------------
   参考 bigbear.webp：黑底上的一张白色测绘网格。这里只做四件事：

     1) 透视
        相机压在 z = 2.7 处，俯角约 25°。投影按 1/zz 缩放，于是
        前景格距大、远处格距小 —— 参考图那种「向地平线收拢」的
        密度，是透视自己长出来的，不用手调。
     2) 一条路径一杯灰度
        线段按「深度 + 高度」算亮度，量化成 7 档，每档一条 Path2D，
        最后一档 stroke 一次。1.5 万段只有 7 次 stroke 调用。
     3) 结点
        每隔 2 格在交叉处点一颗更亮的小圆 —— 参考图前景地面那些
        白点，是让网格「有骨节」的关键，缺了就像一张纱。
     4) 单色
        线只有白（带 6% 的学科色温，肉眼读作中性）。明暗全部来自
        深度与高度；不再有第二个色相、不再有辉光。

   运动：地形沿自身高度做极低频呼吸（振幅 2%，峰形不会散），相机
   缓慢摆动 ±0.05rad，指针带来一点视差。故障改成「整行横向错位」——
   线框地形错行，读起来像测绘信号串扰，比逐点抖动更贴题材。
   ============================================================ */

import { useEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import { buildTerrain, type Terrain } from '../lib/models3d'
import { hueOf } from '../data'
import './MindScene.css'

/** 相机到地形中心的距离 */
const DIST = 2.55
/** 亮度分档：档数越多越顺滑，但每帧多一次 stroke */
const BUCKETS = 7
/** 结点抽样步长（格） */
const DOT_STEP = 2

/** 屏幕坐标缓冲：跨帧复用，避免每帧重新分配 8000×3 个浮点 */
let SX = new Float32Array(0)
let SY = new Float32Array(0)
let KK = new Float32Array(0)
let ROWOFF = new Float32Array(0)

interface Props {
  discipline: string
  /** 面板是否打开：打开时右半屏被面板盖住，降亮度即可 */
  dimmed?: boolean
}

/** 面板打开时的压暗倍率（IT-030：模型退为背景） */
const DIM_OPEN = 0.62

export default function MindScene({ discipline, dimmed = false }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  /** 绘制状态里的 dim（亮度倍率）—— 主 effect 重建 st 时读它，dimmed 变化时改它 */
  const dimRef = useRef(dimmed ? DIM_OPEN : 1)
  const stRef = useRef<{ dim: number } | null>(null)
  const fig = useMemo(() => buildTerrain(discipline), [discipline])
  const figRef = useRef<Terrain>(fig)
  figRef.current = fig

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0
    let H = 0
    let dpr = 1
    let wrapW = 0

    const resize = () => {
      const r = wrap.getBoundingClientRect()
      wrapW = r.width
      dpr = Math.min(1.5, window.devicePixelRatio || 1)
      W = Math.max(1, Math.round(r.width * dpr))
      H = Math.max(1, Math.round(r.height * dpr))
      canvas.width = W
      canvas.height = H
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    /* 首次进入时舞台在做 drill-in 缩放，canvas 建在了「放大 3.5%」的尺寸上；
       transform 不触发 ResizeObserver，动画结束后画布会一直偏宽。
       这里在开场 0.8s 内补几帧测量，把尺寸校回真实布局宽。 */
    let sizeTicks = 0
    let sizeRaf = 0
    const checkSize = () => {
      const r = wrap.getBoundingClientRect()
      if (Math.abs(r.width - wrapW) > 0.5) resize()
      if (++sizeTicks < 48) sizeRaf = requestAnimationFrame(checkSize)
    }
    sizeRaf = requestAnimationFrame(checkSize)

    /* 线色：白里掺 6% 学科色温。肉眼是中性白，但每个学科的「白」略不同 */
    const h0 = hueOf(discipline)
    const lineColor = `hsl(${h0.toFixed(0)} 6% 95%)`
    const dotColor = `hsl(${h0.toFixed(0)} 8% 99%)`

    /* ---- 故障：整行横向错位 ---- */
    let glitching = false
    const makeRowOff = () => {
      const m = figRef.current
      if (ROWOFF.length !== m.rows) ROWOFF = new Float32Array(m.rows)
      ROWOFF.fill(0)
      const bands = 1 + Math.floor(Math.random() * 3)
      for (let b = 0; b < bands; b++) {
        const len = 2 + Math.floor(Math.random() * 14)
        const s = Math.floor(Math.random() * Math.max(1, m.rows - len))
        const dx = (Math.random() - 0.5) * 46 * dpr
        for (let i = s; i < s + len; i++) ROWOFF[i] = dx
      }
    }

    const segs: Path2D[] = new Array(BUCKETS)
    const segCount = new Int32Array(BUCKETS)

    const paint = () => {
      const m: Terrain = figRef.current
      const t = performance.now() - t0
      const sec = t * 0.001

      const narrow = wrapW > 0 && wrapW < 1020
      // 构图：中心压在右侧四分之三处，右缘出血；窄屏再往右让开知识点文字
      const cx = W * (narrow ? 0.84 : 0.755)
      const cy = H * 0.52
      const S = Math.min(W, H) * (narrow ? 0.58 : 0.8)

      /* IT-037：环境动效提速约 1.72 倍（周期 84s→49s / 57s→33s），幅度不变 */
      const yaw = Math.sin(sec * 0.13) * 0.05 + st.px * 0.1
      const pitch = 0.4 + Math.sin(sec * 0.19) * 0.016 + st.py * 0.045
      const cyw = Math.cos(yaw)
      const syw = Math.sin(yaw)
      const cp = Math.cos(pitch)
      const sp = Math.sin(pitch)

      const cols = m.cols
      const rows = m.rows
      const n = rows * cols
      const P = m.pts
      const PH = m.ph

      if (SX.length < n) {
        SX = new Float32Array(n)
        SY = new Float32Array(n)
        KK = new Float32Array(n)
      }
      if (ROWOFF.length !== rows) ROWOFF = new Float32Array(rows)

      /* 入场：地形从「压扁」长到「立体」，同时整体淡入。
         这里用时间直接算，不用 gsap tween —— 首屏时 ticker 可能还没被
         第一帧唤醒，绑在 tween 上的 reveal 会停在 0（模型永远压扁、发灰）。
         时间驱动的版本只要 paint 在跑就一定推进。 */
      const rv = reduce ? 1 : Math.min(1, Math.max(0, (t - 80) / 1400))
      const rev = 1 - Math.pow(1 - rv, 3)
      const yScale = 0.3 + 0.7 * rev
      const a0 = st.dim * (0.12 + 0.88 * rev) * 0.85
      const hRange = Math.max(0.001, m.hMax - m.hMin)

      /* ---- 1. 顶点投影 ---- */
      for (let i = 0; i < n; i++) {
        const i3 = i * 3
        const x = P[i3]
        const z = P[i3 + 2]
        // 呼吸：沿高度伸缩，峰形不散
        const y = P[i3 + 1] * yScale * (1 + 0.022 * Math.sin(sec * 0.95 + PH[i]))

        const xr = x * cyw + z * syw
        const zr = z * cyw - x * syw
        const yc = y * cp - zr * sp
        const zc = y * sp + zr * cp
        let zz = DIST - zc
        if (zz < 0.25) zz = 0.25
        const k = 1 / zz

        const row = (i / cols) | 0
        SX[i] = cx + xr * k * S + (glitching ? ROWOFF[row] : 0)
        SY[i] = cy - yc * k * S
        KK[i] = k
      }

      /* ---- 2. 线段分档 ---- */
      for (let bi = 0; bi < BUCKETS; bi++) {
        segs[bi] = new Path2D()
        segCount[bi] = 0
      }

      /** 一段的亮度：深度占七成，高度占三成 —— 峰脊自然压出白边 */
      const lumOf = (a: number, b: number) => {
        const kAvg = (KK[a] + KK[b]) * 0.5
        let dn = (kAvg - 0.24) * 2 // k ∈ [0.25,0.71] → 0..0.94
        if (dn > 1) dn = 1
        else if (dn < 0) dn = 0
        let hn = (P[a * 3 + 1] + P[b * 3 + 1]) * 0.5
        hn = (hn - m.hMin) / hRange
        if (hn > 1) hn = 1
        else if (hn < 0) hn = 0
        return 0.18 + 0.62 * Math.pow(dn, 1.2) + 0.3 * hn
      }

      const push = (a: number, b: number) => {
        const lum = lumOf(a, b)
        const bi = Math.min(BUCKETS - 1, (lum * BUCKETS) | 0)
        const p = segs[bi]
        p.moveTo(SX[a], SY[a])
        p.lineTo(SX[b], SY[b])
        segCount[bi]++
      }

      // 横向：每一行串成一条折线
      for (let i = 0; i < rows; i++) {
        const base = i * cols
        for (let j = 0; j < cols - 1; j++) push(base + j, base + j + 1)
      }
      // 纵向：每一列串成一条折线
      for (let j = 0; j < cols; j++) {
        for (let i = 0; i < rows - 1; i++) {
          const a = i * cols + j
          push(a, a + cols)
        }
      }

      /* ---- 3. 落地绘制 ---- */
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = lineColor
      ctx.lineWidth = Math.max(0.6, 0.72 * dpr)
      ctx.lineJoin = 'round'
      for (let bi = 0; bi < BUCKETS; bi++) {
        if (!segCount[bi]) continue
        ctx.globalAlpha = a0 * ((bi + 1) / BUCKETS)
        ctx.stroke(segs[bi])
      }

      /* ---- 4. 结点：只在近处点，远处会糊成一片灰 ---- */
      const dots = new Path2D()
      let dotN = 0
      const step = DOT_STEP
      for (let i = 0; i < rows; i += step) {
        const rowBase = i * cols
        for (let j = 0; j < cols; j += step) {
          const a = rowBase + j
          const dn = (KK[a] - 0.24) * 2
          if (dn < 0.28) continue
          const r = (0.55 + 0.85 * Math.min(1, dn)) * dpr
          dots.moveTo(SX[a] + r, SY[a])
          dots.arc(SX[a], SY[a], r, 0, Math.PI * 2)
          dotN++
        }
      }
      if (dotN) {
        ctx.globalAlpha = a0 * 0.5
        ctx.fillStyle = dotColor
        ctx.fill(dots)
      }

      ctx.globalAlpha = 1
    }

    /* ---- 动画状态（GSAP 驱动） ---- */
    const st = { px: 0, py: 0, dim: dimRef.current }
    stRef.current = st
    const t0 = performance.now()

    const pxTo = gsap.quickTo(st, 'px', { duration: 1.1, ease: 'power3.out' })
    const pyTo = gsap.quickTo(st, 'py', { duration: 1.1, ease: 'power3.out' })
    const onMove = (e: PointerEvent) => {
      pxTo((e.clientX / window.innerWidth) * 2 - 1)
      pyTo((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', onMove, { passive: true })

    /* 故障：低频、成组、极短 */
    let glitchTl: gsap.core.Timeline | null = null
    const scheduleGlitch = () => {
      glitchTl = gsap.timeline({ delay: 6 + Math.random() * 8, onComplete: scheduleGlitch })
      if (reduce) return
      const cnt = 2 + Math.floor(Math.random() * 3)
      let at = 0
      for (let i = 0; i < cnt; i++) {
        const hold = 0.05 + Math.random() * 0.06
        glitchTl.call(() => {
          makeRowOff()
          glitching = true
        }, undefined, at)
        glitchTl.call(() => {
          glitching = false
        }, undefined, at + hold)
        at += hold + 0.06 + Math.random() * 0.12
      }
    }
    scheduleGlitch()

    /* GSAP ticker 统一时钟：30fps 足够（地形呼吸很慢），合成开销减半 */
    let acc = 0
    const onTick = (_time: number, dt: number) => {
      acc += dt
      if (acc < 31) return
      acc = 0
      paint()
    }
    gsap.ticker.add(onTick)

    return () => {
      stRef.current = null
      gsap.ticker.remove(onTick)
      glitchTl?.kill()
      pxTo.tween.kill()
      pyTo.tween.kill()
      ro.disconnect()
      cancelAnimationFrame(sizeRaf)
      window.removeEventListener('pointermove', onMove)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fig, discipline])

  /**
   * 面板开合 → 压暗/恢复。
   * 必须单独成 effect：主 effect 只依赖 [fig, discipline]，之前把 dim 写在里面，
   * dimmed 变化时根本不跑，等于「打开面板压暗模型」从来没生效过（IT-030 修）。
   */
  useEffect(() => {
    const target = dimmed ? DIM_OPEN : 1
    dimRef.current = target
    const st = stRef.current
    if (st) gsap.to(st, { dim: target, duration: 0.55, ease: 'power2.out', overwrite: true })
  }, [dimmed])

  return (
    <div className="mindscene" ref={wrapRef} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
