/**
 * 初始页右侧的「局部月球」（2026-11-24，按 MOON / LUNAR AGE 参考图改版）
 *
 * 底图 = 真实月面摄影（public/moon.jpg，左上受光、右侧入暗、黑底已压平）。
 * 关键做法：整块用 `mix-blend-mode: screen` 压在近黑页面上 ——
 * 纯黑背景在 screen 下等于「不出现」，于是月面直接从夜色里浮出来，
 * 不需要抠图、也不会留下矩形接缝；顺带把"局部"（越出视口）做成天然裁切。
 *
 * 上面只叠一层极淡的测绘线（水平准线 + 两端刻度），科技感交给 CSS 的 HUD。
 */
export default function MoonArt() {
  return (
    <div className="hv-moon" aria-hidden="true">
      <img className="hv-moon-img" src={`${import.meta.env.BASE_URL}moon.jpg`} alt="" draggable={false} />
      <svg className="hv-moon-hud" viewBox="0 0 900 900" preserveAspectRatio="none">
        <g stroke="#fff" fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {/* 450 = 圆盘赤道：这条准线在页面上正好落在左侧轮盘的焦点轴上（52vh） */}
          <path d="M-40 450H940" strokeOpacity="0.11" />
          <path d="M-40 450h14M926 450h14" strokeOpacity="0.4" />
          <path d="M120 104h22M120 104v22" strokeOpacity="0.22" />
          <path d="M780 866h-22M780 866v-22" strokeOpacity="0.22" />
        </g>
      </svg>
    </div>
  )
}
