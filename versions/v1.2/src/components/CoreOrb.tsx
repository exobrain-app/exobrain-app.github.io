import { useEffect, useRef } from 'react'
import gsap from 'gsap'

/**
 * 详情页核心球体：会自转的点阵球壳（IT-036）
 *
 * 为什么不用 CSS 径向渐变画球：
 * 径向渐变只能表达「受光球」—— 中心最亮、边缘压暗，读起来是一颗塑料珠 / 玻璃珠。
 * 参考效果里的球是反过来的：**球面由点阵构成，轮廓处最亮、芯部留暗**，
 * 亮的是一圈发光的边缘，不是高光点。CSS 做不出这种「空心光球」，只能上 canvas。
 *
 * 为什么每帧重绘而不是画一张静态图：
 * 静态点阵读起来像贴在球上的贴图；真正的「动态效果」是点沿纬线流动 ——
 * 球缓慢自转、俯仰微微摆动，边缘那一圈亮点的疏密随之呼吸，球才会被读成一个立体物。
 *
 * 亮度：b = .16 + .74(1-|nz|)^1.9 + .07·max(0, y1)，背面点 ×.22，
 * 颜色 hsla(hue + 横向偏移, 92-16b%, 34+44b^.85%, min(.9, b·.62))。
 *
 * IT-039：详情页整体切到参考图的黑白档案语言，球体不再染色 ——
 * `mono` 为真时饱和度归零，横向三段色相退成三段明度，球读作一颗灰阶月面点阵。
 *
 * 性能：约 5500 个点 / 帧。不逐点 fillRect（每点一次 fillStyle 解析太贵），
 * 改为「亮度 9 档 × 横向色相 3 段 = 27 个 Path2D」，每帧 27 次 fill。
 */
const S = 78 // 画布比球体大一圈：bump 让半径最多到 1.05R，68px 盒会把球顶、球底切平
const R = 34
const ROWS = 74
const COLS = 116
const BUCKETS = 9
const HUES = 3

export default function CoreOrb({ hue, dimmed, mono }: { hue: number; dimmed?: boolean; mono?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    cv.width = Math.round(S * dpr)
    cv.height = Math.round(S * dpr)
    const ctx = cv.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const cx = S / 2
    const cy = S / 2

    /* 单位球（含起伏）只算一次；每帧只做旋转 + 投影。
       bump 让正球不那么"工业"，也避免了经纬线完全等距的呆板感。 */
    const ux: number[] = []
    const uy: number[] = []
    const uz: number[] = []
    for (let i = 0; i <= ROWS; i++) {
      const phi = (Math.PI * i) / ROWS
      /* 每一圈的点数按 sin(phi) 缩 —— 否则两极会被 116 个点堆成一块亮斑，
         球顶、球底各出现一条硬边。均匀采样后整颗球读作一层点阵球壳。 */
      const n = Math.max(6, Math.round(COLS * Math.sin(phi)))
      for (let j = 0; j < n; j++) {
        const t = (Math.PI * 2 * j) / n
        const bump = 1 + 0.05 * Math.sin(3 * t) * Math.sin(2 * phi)
        ux.push(Math.sin(phi) * Math.cos(t) * bump)
        uy.push(Math.cos(phi) * bump)
        uz.push(Math.sin(phi) * Math.sin(t) * bump)
      }
    }
    const N = ux.length

    // 27 个桶，每帧重建（Path2D 没有 clear，只能 new）
    const paths: Path2D[] = new Array(BUCKETS * HUES)

    /* t0 的存在是为了让「先手绘一帧」和「ticker 第一帧」相位连续 ——
       gsap.ticker 的 time 是全局时间（可能已经几千秒），直接拿它代入 yaw，
       入场瞬间球会从一个随机角度跳过来。 */
    let t0 = -1
    const draw = (time: number) => {
      if (t0 < 0) t0 = time
      const t = time - t0

      // 自转：约 14s 一圈（IT-037 提速率，原 24s 太温吞）；俯仰 ±0.07rad 摆动，让"极"不固定在一处
      const yaw = 0.5 + t * 0.45
      const pitch = -0.18 + Math.sin(t * 0.72) * 0.07
      const cosY = Math.cos(yaw)
      const sinY = Math.sin(yaw)
      const cosX = Math.cos(pitch)
      const sinX = Math.sin(pitch)

      ctx.clearRect(0, 0, S, S)

      /* 芯部体积光：不点亮球面，只给球心一层很淡的雾，避免中心成为纯黑洞 */
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.06)
      if (mono) {
        core.addColorStop(0, 'hsla(0 0% 96% / 0.12)')
        core.addColorStop(0.58, 'hsla(0 0% 80% / 0.055)')
        core.addColorStop(1, 'hsla(0 0% 70% / 0)')
      } else {
        core.addColorStop(0, `hsla(${hue} 72% 62% / 0.14)`)
        core.addColorStop(0.58, `hsla(${hue} 68% 54% / 0.065)`)
        core.addColorStop(1, `hsla(${hue} 60% 50% / 0)`)
      }
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(cx, cy, R * 1.06, 0, Math.PI * 2)
      ctx.fill()

      for (let k = 0; k < BUCKETS * HUES; k++) paths[k] = new Path2D()

      // 整体亮度缓慢呼吸（±4%），球不至于像一张死图
      const breathe = 0.96 + Math.sin(t * 1.16 + 1.2) * 0.04

      /* 沿纬度滚动的亮度带（周期 ≈ 6.5s，IT-037 提速）。
         均匀点阵绕轴自转时视觉上几乎是旋转对称的 —— 单纯自转看不出"在动"，
         必须有一样东西沿球面位移。这里让一条高斯亮带在 -1..1 之间往复扫过，
         配合自转，点阵才真正读作"活的球壳"。 */
      const wave = Math.sin(t * 0.96)

      for (let i = 0; i < N; i++) {
        const x0 = ux[i]
        const y0 = uy[i]
        const z0 = uz[i]

        const x1 = x0 * cosY + z0 * sinY
        const z1 = -x0 * sinY + z0 * cosY
        const y1 = y0 * cosX - z1 * sinX
        const z2 = y0 * sinX + z1 * cosX

        const nz = z2 < 0 ? -z2 : z2
        let b = 0.26 + 0.64 * Math.pow(1 - nz, 1.8) + 0.08 * (y1 > 0 ? y1 : 0)
        if (z2 <= 0) b *= 0.24

        const dy = y1 - wave
        b += 0.22 * Math.exp(-(dy * dy) / 0.045)

        b *= breathe
        if (b < 0.03) continue

        const k = b >= 1 ? BUCKETS - 1 : (b * BUCKETS) | 0
        // 横向分三段色相：球体左缘偏暖、右缘偏冷，转动时颜色会跟着流动
        const hg = x1 < -0.33 ? 0 : x1 > 0.33 ? 2 : 1
        const s = 0.55 + 0.4 * b
        paths[k * HUES + hg].rect(cx + x1 * R - s / 2, cy - y1 * R - s / 2, s, s)
      }

      // 暗桶先填、亮桶压上去，前后关系靠这一层叠出来
      for (let k = 0; k < BUCKETS; k++) {
        const b = (k + 0.5) / BUCKETS
        const l = 34 + 44 * Math.pow(b, 0.85)
        const a = Math.min(0.95, 0.08 + b * 0.72)
        for (let hg = 0; hg < HUES; hg++) {
          const p = paths[k * HUES + hg]
          const dh = (hg - 1) * 9
          /* 黑白档：三段色相不再偏移色相，改偏移明度（左缘略暗、右缘略亮），
             才保留「球面在转」那一层横向流动，而不是三段一模一样的灰 */
          if (mono) {
            const lm = l + (hg - 1) * 4
            ctx.fillStyle = `hsla(0 0% ${lm.toFixed(1)}% / ${a.toFixed(3)})`
          } else {
            ctx.fillStyle = `hsla(${hue + dh} ${92 - 16 * b}% ${l}% / ${a.toFixed(3)})`
          }
          ctx.fill(p)
        }
      }
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      draw(0)
      return
    }
    draw(0)
    gsap.ticker.add(draw)
    return () => {
      gsap.ticker.remove(draw)
    }
  }, [hue, mono])

  return <canvas ref={ref} className="mv-core-orb" aria-hidden="true" data-dim={dimmed ? '1' : '0'} />
}
