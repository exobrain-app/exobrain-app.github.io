import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { cardById, disciplines, hueOf } from '../data'
import { DISCIPLINE_META, disciplineCount } from '../data/disciplines'
import { groupsOf } from '../data/groups'
import { useElementSize } from '../lib/useElementSize'
import { useSlotWheel } from '../lib/useSlotWheel'
import { wheelEnteredRecently } from '../lib/navFx'
import MindScene from '../components/MindScene'
import CoreOrb from '../components/CoreOrb'
import CardPanel from '../components/CardPanel'
import type { CardData } from '../types'
import './MindView.css'

/**
 * 脑图视图 —— 「轮盘 → 学科」的下钻页（上下级关系，不是同级 tab）：
 * 顶部面包屑「轮盘 / 学科」返回上一级；右侧原「档案 / 瀑布流」入口已随旧版视图下线一并删除。
 *
 * 视觉参考「MOON · LUNAR AGE」黑白档案（IT-039）：
 * - 全页无彩度：球 / 曲线 / 胶囊 / 面板 / 地形一律灰阶，靠明度差分层
 * - 近黑底 + 极淡经纬网格 + 双层胶片颗粒 + HUD 取景框 / 刻度
 * - 左侧学科核心（球上：编号 + 学科名 + 英文名；背后淡同心圆）
 * - 一级分支 = 分类胶囊列，本身也是轮转焦点位：选中分类自动居中，滚轮可转
 * - 二级分支 = 知识点，贝塞尔曲线从激活胶囊扇出；滚轮滚动、点击转焦点
 * - 入场节奏：**先画连线，线落到位再逐个点亮知识点**
 */

const mod = (n: number, m: number) => ((n % m) + m) % m

/**
 * 入场时间轴（秒，从组件挂载算起）。
 * 从轮盘转场进来时整体后移：导航在 290ms 才切路由、遮罩 480ms 起淡出，
 * 起点取 0.42 让「线开始画」发生在遮罩半透的时候，而不是全被盖住。
 */
const T0_NAV = 0.42
const T0_DIRECT = 0.12
/** 知识点统一等连线落位后再起跳（线 0.72s + 错峰；和最后两条线尾有极轻的重叠） */
const LEAF_LAG = 0.8
/**
 * 翻分类时用的等待：线本身还是 0.72s，只是起点从 0 算（不再叠加转场偏移），
 * 叶子比首屏早 0.14s 接上 —— 页内切换若照抄首屏时长，一次换类要空 1.3s，
 * 连点几颗胶囊就像卡住了。尾部线与首条叶子允许轻微重叠，读作「沿线点亮」。
 */
const LEAF_LAG_SWITCH = 0.66

/**
 * 贝塞尔曲线：从扇出点出发，先水平抽出、再贴向目标行 —— 复刻参考图的「扇面」
 * （上下两端的线几乎竖直，中段的线几乎水平，全部在原点收束成一束）
 */
function fanPath(x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0
  const dy = y1 - y0
  return `M ${x0} ${y0} C ${x0 + dx * 0.36} ${y0 + dy * 0.04}, ${x1 - dx * 0.34} ${y1 - dy * 0.26}, ${x1} ${y1}`
}

/**
 * 核心外圈的音频柱：绕球体一圈的细柱，高度像音频电平一样跳动。
 * 角度/长度/时长/延迟全部由索引派生（确定性伪随机），刷新不会重新洗牌。
 */
const EQ_N = 56
const eqRand = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}
const EQ_BARS = Array.from({ length: EQ_N }, (_, i) => ({
  a: (360 / EQ_N) * i,
  r: 46,
  len: 6 + eqRand(i) * 16,
  dur: 0.62 + eqRand(i + 31) * 0.9,
  delay: -eqRand(i + 77) * 1.8,
}))

export default function MindView() {
  /**
   * 从轮盘转场进来时，把入场动画整体后移 100ms —— 让「球体弹出」发生在
   * 转场遮罩开始淡出的那一刻，两段动画接得上，不会有半秒空档。
   * 时间戳判定是幂等的，StrictMode 双渲染也只有一个答案。
   */
  const [enterFx] = useState(() => wheelEnteredRecently())
  /** 入场时间轴起点（转场进来 / 直接打开两档）；只有首屏那一组用它 */
  const t0 = enterFx ? T0_NAV : T0_DIRECT

  const [params] = useSearchParams()
  const raw = params.get('d')
  const discipline = raw && disciplines.includes(raw) ? raw : DISCIPLINE_META[0].name

  const groups = useMemo(() => groupsOf(discipline), [discipline])
  const initialCard = params.get('card')
  /** 深链卡片所属分类（决定胶囊初始焦点） */
  const initialGroupIdx = useMemo(() => {
    if (!initialCard) return 0
    const gi = groups.findIndex((g) => g.cards.some((c) => c.id === initialCard))
    return gi >= 0 ? gi : 0
  }, [groups, initialCard])

  // 一级分支（分类胶囊）：**无限轮播**，动画语言与二级知识点列完全同一套。
  // 分类重复 5 圈铺成一条轨道，只渲染焦点附近的几格。轨道位置用**连续值**，
  // 由 rAF 以 0.13 的系数向目标收敛（与 useSlotWheel 同一个弹簧），位移与透明度
  // 每帧现算 —— 和知识点列一样是「整列滑过去」，而不是 CSS transition 的一格一跳。
  // 交互不变：滚轮仍是每 46px 走一格、点击仍是把某颗带到焦点、停手即吸附。
  const pillsRef = useRef<HTMLDivElement>(null)
  const pillN = groups.length

  /* 舞台尺寸 —— 放在最前：窄屏要按尺寸切换成「原生滚动列表」，
     滚轮 hook 与胶囊列滚轮都得先知道该不该接管指针。 */
  const stageRef = useRef<HTMLDivElement>(null)
  const size = useElementSize(stageRef)

  /**
   * IT-040 版式三档：
   * - wide    ≥1180：桌面原版（球 / 胶囊 / 扇出列三列铺开）
   * - compact 768~1179：同一套扇出几何，但胶囊与弧半径压缩、面板改为右侧抽屉
   * - phone   <768 或 高度 <520（横屏手机）：换成「身份块 + 横滑分类 + 竖列表」，
   *           贝塞尔扇出在这个宽度下无解（168px 胶囊 + 132px 弧 + 200px 标题 > 375px）
   */
  const isPhone = size.w > 0 && (size.w < 768 || size.h < 520)
  const isCompact = !isPhone && size.w > 0 && size.w < 1180

  /** 目标槽位（整数）：滚轮 / 点击只改它 */
  const pillTargetRef = useRef(pillN * 2 + initialGroupIdx)
  /** 显示槽位（连续）：每帧向目标收敛 */
  const pillOffRef = useRef(pillN * 2 + initialGroupIdx)
  const [pillView, setPillView] = useState(pillOffRef.current)
  const wheelAcc = useRef(0)

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const gap = pillTargetRef.current - pillOffRef.current
      if (Math.abs(gap) > 0.002) {
        pillOffRef.current += gap * 0.13
        setPillView(pillOffRef.current)
      } else if (gap !== 0) {
        /* 收敛尾段直接落到整数位：留 0.002 的残差会让最外侧多出半格，
           看起来少一颗胶囊、中心也偏零点几像素 */
        pillOffRef.current = pillTargetRef.current
        setPillView(pillOffRef.current)
      }
      /* 归一：目标与显示值**同时**平移一个周期。轨道内容以 n 为周期，平移后画面分毫不变，
         所以任何一帧做都看不出来 —— 不像「等一格动画走完再硬挪」那样得关过渡。 */
      if (pillN > 1) {
        if (pillTargetRef.current >= pillN * 3) {
          pillTargetRef.current -= pillN
          pillOffRef.current -= pillN
          setPillView(pillOffRef.current)
        } else if (pillTargetRef.current < pillN * 2) {
          pillTargetRef.current += pillN
          pillOffRef.current += pillN
          setPillView(pillOffRef.current)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [pillN])

  // 胶囊列自己消化滚轮（不再冒泡给舞台）；一格一格走，手感与之前一致
  useEffect(() => {
    // 窄屏胶囊是横向滚动条，垂直滚轮要留给页面/列表，不能被它吃掉
    if (isPhone) return
    const el = pillsRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // 胶囊列自己消化滚轮，不再冒泡给舞台（舞台滚轮 = 知识点列表）
      e.stopPropagation()
      wheelAcc.current += e.deltaY
      // 只有一个分类时没有「下一个」，别推进轨道
      if (pillN <= 1) return
      if (Math.abs(wheelAcc.current) > 46) {
        const dir = Math.sign(wheelAcc.current)
        wheelAcc.current = 0
        pillTargetRef.current += dir
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [pillN, isPhone])

  // URL 切学科时回到第一个分类（保留首次挂载的深链定位）
  const prevDisc = useRef(discipline)
  useEffect(() => {
    if (prevDisc.current !== discipline) {
      prevDisc.current = discipline
      pillTargetRef.current = groups.length * 2
      pillOffRef.current = groups.length * 2
      setPillView(groups.length * 2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discipline])

  /** 焦点分类下标：与知识点列的 focusIndex 同一算法（圆整后的槽位） */
  const pillFocus = mod(Math.round(pillView), pillN)
  const group = groups[pillFocus]
  const leaves = group.cards

  /**
   * 每一组知识点都各自走一遍「先画连线、再点亮知识点」。
   * base / lag 记在「组身份」上：
   *   · 首屏那次从 t0 起算（让开转场遮罩），lag 用 LEAF_LAG；
   *   · 之后翻分类一律从 0 起算，lag 用 LEAF_LAG_SWITCH。
   * 之前这里是 `boot` 布尔：翻分类时把它置 false，结果叶子连淡入都不挂，
   * 而线的延迟 `t0 + …` 早已过期 —— 于是线瞬间出现、知识点反而更早到位，
   * 顺序正好颠倒。改用「按组计时」后，翻一次分类就重排一次时间轴。
   * 用 ref 不用 state：值在一组内容存续期间必须恒定，中途改 animation-delay
   * 会让进行中的动画跳帧。
   */
  const groupKey = `${discipline}/${group.name}`
  const seqRef = useRef({ key: groupKey, base: t0, lag: LEAF_LAG })
  if (seqRef.current.key !== groupKey) {
    seqRef.current = { key: groupKey, base: 0, lag: LEAF_LAG_SWITCH }
  }
  const seq = seqRef.current

  /** 点击某颗胶囊：走最近的一圈把它带到焦点（同 useSlotWheel.focusOn） */
  const focusPill = (j: number) => {
    if (pillN <= 1) return
    const k = Math.round((pillOffRef.current - j) / pillN)
    pillTargetRef.current = j + k * pillN
  }

  // 二级分支（知识点）：滚轮绑定在整块舞台上（胶囊列会 stopPropagation 截走自己的滚轮）
  const leafWheel = useSlotWheel(leaves.length, stageRef, {
    resetKey: `${discipline}/${group.name}`,
    // 窄屏列表走原生滚动，滚轮 hook 再 preventDefault 会锁死触控板
    enabled: !isPhone,
  })

  // 详情深链：?card=<id>（须属于当前学科）
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const c = cardById(initialCard)
    return c && c.discipline === discipline ? c.id : null
  })
  // 渲染路径上的查表：滚动时本组件每帧重渲染，走 Map 而不是全表 find
  const found = cardById(selectedId)
  const selected: CardData | null = found && found.discipline === discipline ? found : null

  // 切换分类时关掉不属于当前分类的详情
  const prevGroup = useRef(group.name)
  useEffect(() => {
    if (prevGroup.current !== group.name) {
      prevGroup.current = group.name
      setSelectedId(null)
    }
  }, [group.name])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const hue = hueOf(discipline)
  const meta = DISCIPLINE_META.find((d) => d.name === discipline)

  // ---- 几何 ----
  const { w, h } = size
  /**
   * IT-040：三档版式的几何只有一套公式，靠这三个系数分叉。
   * compact（平板）不是「等比缩小」：胶囊与弧半径压得更狠，
   * 因为 768px 宽要同时放下球、胶囊、弧、标题 —— 等比缩会把文字压到读不清。
   */
  const core = { x: w * (isCompact ? 0.082 : 0.115), y: h * 0.5 }
  const pillW = isCompact ? 168 : 206
  const pillH = isCompact ? 46 : 52
  const pillGap = isCompact ? 12 : 16
  /** 一级分支一次最多显示 7 个（焦点居中，上下各 3） */
  const PILL_HALF = 3
  /** 胶囊基线步距；视口过矮时等比压缩，保证 7 个始终完整落在画面内 */
  const pillStep = Math.min(pillH + pillGap, Math.max(pillH + 6, (h * 0.5 - 110) / PILL_HALF))
  const pcx = w * (isCompact ? 0.272 : 0.28)
  /** 扇出点：激活胶囊右缘再右挪一点，所有曲线在此收成一束 */
  const fanX = pcx + pillW / 2 + 16
  const fanY = core.y
  /** 单侧行数上限（不管内容多少都不再增加，避免挤成一团） */
  const SLOTS = isCompact ? 6 : 8
  /**
   * 一行的实际身高 ≈ 40px（13.4px 标题 + 9px 编码小字两行 + 内边距）。
   * 行距低于这个值两行文字就会贴在一起 —— 内容多时**宁可少显示几行**，
   * 靠滚轮翻看不重叠的内容，也不靠压行距硬塞。
   */
  const ROW_MIN = 46
  /** 弧顶到扇出点的水平距离（中段最靠右的位置）：越小，知识点列越贴近一级分支 */
  const arcR = isCompact
    ? Math.min(215, Math.max(132, w * 0.13))
    : Math.min(340, Math.max(200, w * 0.16))
  /** 可用纵向半带：扣掉顶栏与底部提示，行只能排在这个范围内 */
  const vHalf = Math.max(120, h * 0.5 - 96)
  /**
   * 单侧可见行数 = 三个约束取最小：
   * ① 横向槽位上限 SLOTS ② 分组大小（不足时自然减少）③ 可用高度 ÷ 最小行距
   */
  const slots = Math.max(
    1,
    Math.min(SLOTS, Math.floor((leaves.length - 1) / 2) || 1, Math.floor(vHalf / ROW_MIN)),
  )
  /** 行距上限：分组小时不要散得太开，保持列紧凑好读 */
  const leafGap = Math.min(64, vHalf / slots)
  /** 中段与两端的横向落差：0.42 比参考图的 0.62 更平，列读起来更整齐 */
  const bow = arcR * 0.42
  const fy = h * 0.5

  /**
   * 知识点列弧线（参考图方向）：x = 弧顶 − bow·(y/vHalf)²
   * 中段最靠右、越往上下两端越往回收成 `)`；行距等距（参考图行距也是等距的）。
   * 旧实现 x = fx + BOW·(y/half)² 方向相反（`(`），已废弃。
   */
  const leafX = (y: number) => fanX + arcR - bow * Math.pow(y / vHalf, 2)

  /**
   * 轨道槽位：分类重复 5 圈铺成一条轨道，位置 s = j − pillView（j 是轨道下标）。
   * 焦点的目标槽位始终在中间那一圈（[2n, 3n)），视野上下两侧永远有内容可补；
   * 5 圈只是给「归一」留缓冲，实际只渲染带内那几颗。
   */
  const PILL_ITEMS = useMemo(() => Array.from({ length: 5 }, () => groups).flat(), [groups])

  /**
   * 焦点那颗**永远在 s = 0**（画面正中，与左侧球心同高），切换时整列滚过去。
   *
   * 轨道是按周期 n 复制的，所以「可见槽位」必须比 n 窄：连续 n+1 个槽位里
   * 必然出现一对同名胶囊。半宽取 min(7 格视野的一半, (n−1)/2)：
   *   n=1 → 0（只有一个分类，不滚动）  n=3 → ±1  n=8 → ±3
   * 偶数 n 时向上取整会少显示一颗 —— 这是"选中居中"且"不重复"的必要代价，
   * 缺的那颗滚一格就转进来。n=2 会有一对同名落在同一视野内，仅作兜底存在。
   */
  const pillHalf = pillN <= 1 ? 0 : Math.min(PILL_HALF, Math.max(1, Math.floor((pillN - 1) / 2)))

  /**
   * 逐颗算透明度，曲线**与知识点列一字不差**：焦点 1、最外侧 0.58（再往外 0）。
   * 多渲染最外一格（opacity 0）是为了让滑进来的那颗从 0 淡上来 ——
   * 与 `.mv-leaf` 的 `show: abs <= slots + 1` 同一个处理，边界不会 pop。
   */
  const pillSlots = PILL_ITEMS.map((g, j) => {
    const s = j - pillView
    const abs = Math.abs(s)
    const fade = pillHalf <= 0 ? (abs < 0.5 ? 1 : 0) : abs <= pillHalf ? 1 - (abs / pillHalf) * 0.42 : 0
    return { g, key: `t-${j}`, s, abs, fade, active: j === Math.round(pillView), target: j }
  }).filter((p) => p.abs <= pillHalf + 1)

  /**
   * 分类列计数（`01 — 08`）：线性轮转后下方也会有胶囊滑进来（s = pillHalf+1），
   * 计数必须压在那颗的底边之下；屏幕不够高就整条不显示，避免与胶囊叠字。
   */
  const pillCountTop = core.y + (pillHalf + 1) * pillStep + pillH / 2 + 26
  const showPillCount = groups.length > pillHalf * 2 + 1 && pillCountTop < h - 16

  const placed = leaves.map((c, i) => {
    const s = mod(i + leafWheel.offset + leaves.length / 2, leaves.length) - leaves.length / 2
    const abs = Math.abs(s)
    const y = s * leafGap
    // 多渲染一格用于淡出过渡（opacity → 0），避免行到边界时突然消失
    const fade = abs <= slots ? 1 - (abs / slots) * 0.42 : 0
    return { card: c, i, s, abs, y, fade, x: leafX(y), show: abs <= slots + 1 }
  })

  // 详情面板：该卡所属的一级分类（头部面包屑用）
  const groupOfCard = selected ? groups.find((g) => g.cards.some((c) => c.id === selected.id)) : null
  const discIdx = String(DISCIPLINE_META.findIndex((d) => d.name === discipline) + 1).padStart(2, '0')

  /**
   * 窄屏：横滑分类条把当前分类滚到中间。
   * 这里**不能**用 scrollIntoView —— 它会连同文档一起滚（overflow:hidden 挡不住
   * 程序化滚动，实测整页被横向推了 23px，右侧露出一条黑边）。
   * 直接改容器自己的 scrollLeft，只影响这条横滑带。
   */
  const catsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!isPhone) return
    const box = catsRef.current
    const act = box?.querySelector<HTMLElement>('.mv-mb-cat.is-active')
    if (!box || !act) return
    box.scrollTo({
      left: act.offsetLeft - box.clientWidth / 2 + act.clientWidth / 2,
      behavior: 'smooth',
    })
  }, [pillFocus, isPhone])

  /**
   * IT-040 窄屏舞台：扇出在这个宽度下无解（胶囊 206 + 弧 200 + 标题 200 > 375），
   * 于是把**语义**保留、**几何**换掉：
   *   身份（球 + 学科名） → 一级分类（横滑） → 二级知识点（竖列表）
   * 连线退成列表左缘一条发丝竖轨，仍然「先画线、再逐条落位」——
   * 只是把一张扇形拆成一条直线，不是丢掉连线的语言。
   */
  const mobileStage = (
    <div className="mv-mb">
      <div className="mv-mb-hero">
        <div className="mv-mb-orb">
          <CoreOrb hue={hue} dimmed={!!selected} />
        </div>
        <div className="mv-mb-id">
          <span className="mv-core-idx">D·{discIdx}</span>
          <h1 className="mv-mb-name">{discipline}</h1>
          <span className="mv-core-en">{meta?.en}</span>
          <span className="mv-mb-meta">
            <b>{disciplineCount[discipline]}</b> 卡牌
            <i />
            <b>{String(groups.length).padStart(2, '0')}</b> 分类
          </span>
        </div>
      </div>

      <div className="mv-mb-cats" role="group" aria-label="知识点分类" ref={catsRef}>
        {groups.map((g, j) => (
          <button
            key={g.name}
            aria-pressed={j === pillFocus}
            className={`mv-mb-cat${j === pillFocus ? ' is-active' : ''}${j === 0 ? ' is-origin' : ''}`}
            onClick={() => focusPill(j)}
          >
            <i aria-hidden="true">{String(j + 1).padStart(2, '0')}</i>
            <span>{g.name}</span>
            <b>{g.cards.length}</b>
          </button>
        ))}
      </div>

      <div className="mv-mb-head">
        <span>知识点</span>
        <i className="mv-mb-rule" />
        <span className="mv-mb-pos">
          {String(pillFocus + 1).padStart(2, '0')} / {String(groups.length).padStart(2, '0')}
        </span>
      </div>

      <ol className="mv-mb-list" key={`${discipline}/${group.name}`}>
        {leaves.map((c, i) => (
          <li key={c.id} style={{ '--i': i } as React.CSSProperties}>
            <button
              className={`mv-mb-leaf${selected?.id === c.id ? ' is-selected' : ''}${i === 0 && pillFocus === 0 ? ' is-origin' : ''}`}
              onClick={(e) => {
                // 同桌面版：阻止冒泡到 .mv 的「点空白关闭」，否则刚打开就被关掉
                e.stopPropagation()
                setSelectedId(c.id)
              }}
            >
              <span className="mv-mb-no">{String(i + 1).padStart(2, '0')}</span>
              <span className="mv-mb-leaf-body">
                <span className="mv-mb-leaf-title">{c.title}</span>
                <span className="mv-mb-leaf-sub">
                  <span className="mv-leaf-code">{c.id.toUpperCase()}</span>
                  {c.tags.slice(0, 2).map((tg) => (
                    <span className="mv-leaf-tag" key={tg}>{tg}</span>
                  ))}
                </span>
              </span>
              <i className="mv-mb-chev" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ol>
    </div>
  )

  return (
    <div
      className={`mv mono${enterFx ? ' is-nav-enter' : ''}`}
      style={{ '--mv-hue': hue } as React.CSSProperties}
      onClick={(e) => {
        // 点空白处关闭详情卡片（面板内部与知识点行上的点击不算空白）
        if (!(e.target as HTMLElement).closest('.mv-panel')) setSelectedId(null)
      }}
    >
      <div className="mv-stage" ref={stageRef}>
        {/* 右侧留白里的立体模型（canvas，按学科切换几何，缓慢自转 + 低频故障）。
            窄屏不挂载：那套纵向流没有它的位置，挂上去只是让一条 rAF 空转。 */}
        {!isPhone && <MindScene discipline={discipline} dimmed={!!selected} />}

        {isPhone ? mobileStage : (
        <>
        {/* 背景光晕（跟随学科色相） */}
        <div
          className="mv-glow"
          style={{ left: core.x, top: core.y, background: 'radial-gradient(circle, rgba(255, 255, 255, 0.09), transparent 65%)' }}
        />

        {/* 核心背后的淡同心大圆（参考图背景圆弧） */}
        <div className="mv-core-backdrop" style={{ left: core.x, top: core.y }}>
          <i className="mv-core-circle mv-core-circle-1" />
          <i className="mv-core-circle mv-core-circle-2" />
          <i className="mv-core-circle mv-core-circle-3" />
        </div>

        {/* 学科名（参考图：标签在球体上方，号码在最上一行） */}
        <div className="mv-core-label" style={{ left: core.x, top: core.y - 118 }}>
          <span className="mv-core-idx">
            D·{String(DISCIPLINE_META.findIndex((d) => d.name === discipline) + 1).padStart(2, '0')}
          </span>
          <span className="mv-core-name">{discipline}</span>
          <span className="mv-core-en">{meta?.en}</span>
        </div>

        {/* 左侧核心：学科球体 + 外圈音频柱 */}
        <div className="mv-core" style={{ left: core.x, top: core.y }}>
          {/* 外圈从"旋转刻度环"换成"跳动的音频柱"：球体像在发声 */}
          <div className="mv-eq" aria-hidden="true">
            {EQ_BARS.map((b, i) => (
              <span
                key={i}
                className={`mv-eq-bar mv-eq-bar-${i % 3}`}
                style={{ '--a': `${b.a}deg`, '--r': `${b.r}px`, '--len': `${b.len}px` } as React.CSSProperties}
              >
                <i style={{ animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s` }} />
              </span>
            ))}
          </div>
          {/* 球体：点阵光球（轮廓发光，芯部留暗），黑白档不再染色 */}
          <CoreOrb hue={hue} dimmed={!!selected} />
        </div>

        {/* 巨型标题残影：参考图 MOON 那层「模糊大字」的余韵。
            只做底纹（5% 白 + 7px 模糊），不进布局、不吃指针 —— 它的作用是
            让左下角那大片空黑有一层起伏，而不是一块死底。 */}
        <div className="mv-ghost" aria-hidden="true">
          {meta?.en}
        </div>

        {/* 一级分支：分类胶囊轮转列（焦点恒在正中，滚轮/点击自动滚到位） */}
        <div className="mv-pills" ref={pillsRef} aria-label="知识点分类">
          {pillSlots.map(({ g, key, s, abs, fade, active, target }) => {
            const out = abs > pillHalf
            return (
              <button
                key={key}
                className={`mv-pill${active ? ' is-active' : ''}${target % groups.length === 0 ? ' is-origin' : ''}`}
                aria-hidden={out || undefined}
                tabIndex={out ? -1 : undefined}
                style={{
                  transform: `translate3d(${pcx}px, ${core.y + s * pillStep}px, 0) translate(-50%, -50%)`,
                  width: pillW,
                  height: pillH,
                  opacity: fade,
                  pointerEvents: out ? 'none' : undefined,
                }}
                onClick={() => focusPill(target)}
              >
                <span className="mv-pill-name">{g.name}</span>
                <span className="mv-pill-count">{g.cards.length}</span>
              </button>
            )
          })}
        </div>

        {/* 分类列计数：只显示 7 个，用计数提示还有多少组可以滚出来 */}
        {showPillCount && (
          <div className="mv-pill-count-idx" style={{ left: pcx, top: pillCountTop }}>
            {String(pillFocus + 1).padStart(2, '0')}
            <i />
            {String(groups.length).padStart(2, '0')}
          </div>
        )}

        {/* 曲线扇出：核心 -> 胶囊（暗）+ 胶囊 -> 知识点（亮，描边入场） */}
        <svg className="mv-lines" width={w} height={h} aria-hidden="true">
          {w > 0 &&
            pillSlots
              .filter((p) => Math.abs(p.s) <= pillHalf)
              .map((p) => (
                <path
                  key={`f-${p.key}`}
                  className={`mv-line-faint${p.active ? ' is-on' : ''}`}
                  d={fanPath(core.x + 66, core.y, pcx - pillW / 2 - 6, core.y + p.s * pillStep)}
                />
              ))}
          {w > 0 &&
            placed
              .filter((p) => p.abs <= slots)
              .map((p) => (
                <path
                  key={p.card.id}
                  className={`mv-line${p.i === leafWheel.focusIndex ? ' is-active' : ''}`}
                  d={fanPath(fanX, fanY, p.x - 2, fy + p.y)}
                  pathLength={1}
                  style={{ animationDelay: `${(seq.base + p.abs * 0.018).toFixed(3)}s`, opacity: Math.max(0.12, p.fade * 0.92) }}
                />
              ))}
        </svg>

        {/* 扇出点的光斑（参考图：所有曲线在此收成一束并爆出高光） */}
        <div className="mv-fan-core" style={{ left: fanX, top: fanY }} />

        {/* 二级分支：知识点叶子（与舞台同坐标系，曲线端点才对齐） */}
        <div className="mv-leafzone">
          {w > 0 && (
            <div key={`${discipline}/${group.name}`} className="mv-leaves">
              {placed
                .filter((p) => p.show)
                .map((p) => {
                  const active = p.i === leafWheel.focusIndex
                  /* 起点叶子：只有「第 01 组第 01 条」才带锚点 —— 那是整个学科归档的入口。
                     如果每组第一条都标，切几次分类就会满屏方框，标记本身失去意义。
                     端点圆点改成空心方框，与「当前焦点 = 实心亮点」分开；
                     激活态的内联样式会让 node 重新变实心，所以这里要一起让位。 */
                  const isOrigin = p.i === 0 && pillFocus === 0
                  return (
                    <button
                      key={p.card.id}
                      className={`mv-leaf${active ? ' is-active' : ''}${selected?.id === p.card.id ? ' is-selected' : ''}${isOrigin ? ' is-origin' : ''}`}
                      style={{
                        // -9：让「标题行」的视觉中线正好落在曲线端点上
                        transform: `translate3d(${p.x}px, ${fy + p.y - 9}px, 0)`,
                        opacity: p.fade,
                        // 连线落位之后才轮到知识点：距离中心越远越晚，读作「沿着线点亮」
                        '--in': `${(seq.base + seq.lag + p.abs * 0.045).toFixed(3)}s`,
                      } as React.CSSProperties}
                      onClick={(e) => {
                        // 阻止冒泡到 .mv 的「点空白关闭」，否则刚打开就被关掉
                        e.stopPropagation()
                        leafWheel.focusOn(p.i)
                        setSelectedId(p.card.id)
                      }}
                    >
                      {/* 曲线端点上的节点圆点（参考图：每行左端一个亮点） */}
                      <i
                        className="mv-leaf-node"
                        style={
                          active && !isOrigin
                            ? { background: 'rgba(255, 255, 255, 0.94)', boxShadow: '0 0 10px rgba(255, 255, 255, 0.6)' }
                            : undefined
                        }
                      />
                      <span className="mv-leaf-body">
                        <span className="mv-leaf-title">{p.card.title}</span>
                        <span className="mv-leaf-sub">
                          <span className="mv-leaf-code">{p.card.id.toUpperCase()}</span>
                          {p.card.tags.slice(0, 2).map((tg) => (
                            <span className="mv-leaf-tag" key={tg}>{tg}</span>
                          ))}
                        </span>
                      </span>
                    </button>
                  )
                })}
            </div>
          )}
        </div>

        <footer className="mv-hint">
          {`滚轮：分类列 / 知识点列 · 点击转焦点 · 点空白或 ESC 关闭详情`}
        </footer>
        </>
        )}
      </div>

      {/* 顶栏：面包屑（轮盘 → 学科） */}
      <header className="mv-topbar">
        <div className="mv-crumb">
          <Link to="/" className="mv-brand-logo-link" aria-label="exoBrain 首页">
            <img src={`${import.meta.env.BASE_URL}exoBrain_logo.png`} alt="exoBrain" width={104} height={16} />
          </Link>
          <Link to="/" className="mv-crumb-back" aria-label="返回学科轮盘">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M13 8H3M7 4L3 8l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
          <Link to="/" className="mv-crumb-link">轮盘</Link>
          <span className="mv-crumb-sep">/</span>
          <span className="mv-crumb-current">{discipline}</span>
        </div>

        {/* 顶栏正中：录制状态点（参考图顶栏中央那行 REC），纯装饰 */}
        <div className="mv-rec" aria-hidden="true">
          <i />
          REC
        </div>

        {/* 规模：卡牌数与分类数。挂在顶栏右端（IT-035）——
            原先压在核心球正下方，把「学科名—球—分类列」的竖向节奏打乱了；
            挪到标题行之后，左列只剩三档：名 / 球 / 页码。 */}
        <div className="mv-count">
          <b>{disciplineCount[discipline]}</b>
          <span>卡牌</span>
          <i />
          <b>{String(groups.length).padStart(2, '0')}</b>
          <span>分类</span>
        </div>
      </header>

      {/* 窄屏详情遮罩：面板变成抽屉 / 底部工作表后，背后必须先压暗 ——
          否则列表文字会透过毛玻璃读成噪点。桌面档整层 display:none，不参与渲染。 */}
      <div className={`mv-panel-scrim${selected ? ' is-on' : ''}`} aria-hidden="true" />

      {/* 详情卡片：与博物馆视图共用同一个组件（components/CardPanel）——
          两处的卡片必须是同一张脸，样式只在 MindView.css 里维护一份。 */}
      <CardPanel
        card={selected}
        discipline={discipline}
        groupName={groupOfCard?.name}
        onClose={() => setSelectedId(null)}
      />

      {/* 舞台取景框（IT-039）：四角括号 + 右侧 +/− 刻度，照参考图那套测绘 HUD。
          纯装饰层：不吃指针、不进 tab 序列，也不参与任何几何计算。 */}
      {/* 版权独立在 HUD 之外：手机档 .mv-hud 整体隐藏，页脚落款仍保留 */}
      <div className="mv-copyright">© 2026 Sevenwood.L</div>

      <div className="mv-hud" aria-hidden="true">
        <i className="mv-bracket mv-bracket-tl" />
        <i className="mv-bracket mv-bracket-tr" />
        <i className="mv-bracket mv-bracket-bl" />
        <i className="mv-bracket mv-bracket-br" />
        <div className="mv-scale">
          <span>+</span>
          <span>−</span>
        </div>
      </div>
    </div>
  )
}
