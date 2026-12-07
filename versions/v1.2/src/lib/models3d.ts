/* ============================================================
   models3d.ts —— 脑图页右侧的「线框地形」几何库（IT-035）
   ------------------------------------------------------------
   参考素材 bigbear.webp：纯黑底上的一张白色测绘网格 —— 山脊在
   远处连成剪影，前景网格向镜头铺开，结点是一颗颗更亮的小圆点。
   没有任何着色、没有第二种颜色，厚薄全靠透视压缩与线密度。

   与旧版（IT-021 点阵雕塑）的根本区别：

     1) 不再用形状区分学科
        旧版 14 个学科各有体块（球/方锥/沙漏/台地/贝壳…），看图先认形。
        现在所有学科都是**同一片地形**，形态语言只有一种。
     2) 差异改由「数值」承担
        峰的数量与位置、峰高、峰的胖瘦、三层噪声的频率与幅值、
        谷底基线、甚至采样密度，全部由学科名的哈希种子派生 ——
        思维模型是群峰，经济学可能是一片低缓丘陵，但一眼仍是同一套测绘。
     3) 单色
        线条只有白的一个色相，明暗来自深度（近亮远淡）、高度（脊线
        压出白边）和透视（陡坡处格距被压窄 → 自动成亮带）。
        学科色只留在页面别处（核心球、胶囊左轨、扇出线），模型退成
        一张中性的蓝色图纸式背景。

   几何是规则 (x,z) 网格，投影在渲染层做；这里只负责把高度场算准。
   数据结构保持扁平 Float32Array，渲染层直接按 row*cols+col 取。
   ============================================================ */

export interface Terrain {
  /** 顶点世界坐标（每 3 个一组），顺序 = row * cols + col */
  pts: Float32Array
  /** 每顶点的呼吸相位（避免每帧重算三角函数） */
  ph: Float32Array
  cols: number
  rows: number
  /** 地形在世界里的半宽 / 半深 */
  spanX: number
  spanZ: number
  /** 高度范围：渲染层据此归一化，给峰顶补一点白 */
  hMin: number
  hMax: number
  seed: number
}

/** 字符串 → 32 位种子（FNV-1a）：同一学科每次进页面都是同一片山 */
const hashStr = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** mulberry32：小而稳的 PRNG，用来把种子铺成一组参数 */
const mulberry32 = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** 2D 值噪声：格点哈希 + 平滑插值，返回 0..1 */
const noise2 = (x: number, z: number, s: number): number => {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const h = (i: number, j: number) => {
    const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453
    return v - Math.floor(v)
  }
  const u = smooth(xf)
  const v = smooth(zf)
  const a = h(xi, zi)
  const b = h(xi + 1, zi)
  const c = h(xi, zi + 1)
  const d = h(xi + 1, zi + 1)
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
}

/**
 * 生成一个学科的地形。
 * 所有随机量都从学科名派生 —— 不传时间、不传随机源，结果可复现。
 */
export function buildTerrain(discipline: string): Terrain {
  const seed = hashStr(discipline)
  const R = mulberry32(seed)

  const spanX = 1.72
  const spanZ = 1.5

  /* ---- 峰群：主峰 1 座 + 次峰 2~5 座 ---- */
  const nPeak = 3 + Math.floor(R() * 4)
  const scale = 0.74 + R() * 0.5
  const peaks: { x: number; z: number; a: number; s: number; s2: number }[] = []
  for (let i = 0; i < nPeak; i++) {
    const main = i === 0
    peaks.push({
      // 主峰略偏左（参考图的构图重心），次峰散在中段
      x: main ? -0.4 + R() * 0.55 : (R() * 2 - 1) * 1.12,
      z: main ? -0.05 + R() * 0.3 : (R() * 2 - 1) * 1.05,
      a: (main ? 1.0 + R() * 0.62 : 0.3 + R() * 0.55) * scale,
      s: main ? 0.34 + R() * 0.18 : 0.16 + R() * 0.22,
      s2: 0.6 + R() * 0.5,
    })
  }

  /* ---- 三层噪声：大起伏 / 中褶皱 / 细颗粒 ---- */
  const nf = [1.2 + R() * 1.1, 2.9 + R() * 1.9, 6.2 + R() * 3.4]
  const na = [0.055 + R() * 0.06, 0.024 + R() * 0.03, 0.008 + R() * 0.014]
  const ns = [R() * 97, R() * 97, R() * 97]
  const base = -0.24 + R() * 0.12
  const ridge = 0.28 + R() * 0.34

  /** 高度场：高斯峰群 + fBm 噪声 + 边缘收敛（远处留一条地平线） */
  const H = (x: number, z: number): number => {
    let v = base
    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i]
      const dx = x - p.x
      const dz = (z - p.z) * p.s2
      v += p.a * Math.exp(-(dx * dx + dz * dz) / (p.s * p.s))
    }
    for (let i = 0; i < 3; i++) {
      v += (noise2(x * nf[i], z * nf[i], ns[i]) - 0.5) * 2 * na[i]
    }
    /* 山脊：1−|2n−1| 把噪声折出锐脊，只叠在最外层低频上。
       没有这一步，高斯峰只会是一个个光滑的包。 */
    const n0 = noise2(x * nf[0] * 1.6, z * nf[0] * 1.6, ns[0] + 31)
    v += (1 - Math.abs(2 * n0 - 1)) * ridge * 0.34
    // 边缘收敛：外围 30% 压回谷底，剪影才有地平线而不是断崖
    const e = Math.max(Math.abs(x) / spanX, Math.abs(z) / spanZ)
    const taper = 1 - smooth(Math.min(1, Math.max(0, (e - 0.7) / 0.3))) * 0.94
    return v * taper
  }

  const cols = 74 + Math.floor(R() * 8)
  const rows = 54 + Math.floor(R() * 10)
  const n = rows * cols
  const pts = new Float32Array(n * 3)
  const ph = new Float32Array(n)
  let hMin = Infinity
  let hMax = -Infinity

  for (let i = 0; i < rows; i++) {
    const z = -spanZ + (2 * spanZ * i) / (rows - 1)
    for (let j = 0; j < cols; j++) {
      const x = -spanX + (2 * spanX * j) / (cols - 1)
      const y = H(x, z)
      const k = i * cols + j
      pts[k * 3] = x
      pts[k * 3 + 1] = y
      pts[k * 3 + 2] = z
      ph[k] = x * 2.6 + z * 3.4 + (R() - 0.5) * 0.5
      if (y < hMin) hMin = y
      if (y > hMax) hMax = y
    }
  }

  /* 统一绝对高度：峰的形状、数量、位置全随机，但最高那座峰的高度有上限 ——
     否则某个学科会顶穿画布上缘，压到顶栏读数。这里只缩放，不改相对起伏。 */
  const targetH = 0.98 + R() * 0.3
  const cur = hMax - hMin
  if (cur > 1e-3) {
    const k = targetH / cur
    for (let i = 0; i < n; i++) pts[i * 3 + 1] = (pts[i * 3 + 1] - hMin) * k - 0.42
    hMin = -0.42
    hMax = -0.42 + targetH
  }

  return { pts, ph, cols, rows, spanX, spanZ, hMin, hMax, seed }
}
