import { useSyncExternalStore } from 'react'
import { getNavFx, subscribeNavFx, NAVFX } from '../lib/navFx'
import './NavFx.css'

/**
 * 跨页转场的渲染层（常驻在 Routes 之外，navigate 前后都不卸载）。
 *
 * 两层：
 * - iris：从点击处扩张的实心圆，负责把旧页面「盖掉」；
 * - copy：遮罩中央的学科名，充当两个页面之间的连续性锚点（同一学科被带过去）。
 *
 * 纯 transform / opacity 动画 + pointer-events:none，不介入任何点击；
 * 大面积遮罩不使用 backdrop-filter（那会在切页瞬间掉帧）。
 */
export default function NavFx() {
  const fx = useSyncExternalStore(subscribeNavFx, getNavFx, getNavFx)
  if (fx.phase === 'idle') return null

  return (
    <div
      className={`navfx${fx.phase === 'reveal' ? ' is-reveal' : ''}`}
      key={fx.key}
      aria-hidden="true"
      style={
        {
          '--nfx-cover': `${NAVFX.cover}ms`,
          '--nfx-fade': `${NAVFX.fade}ms`,
        } as React.CSSProperties
      }
    >
      <div
        className="navfx-iris"
        style={{
          left: fx.x,
          top: fx.y,
          width: fx.r * 2,
          height: fx.r * 2,
          marginLeft: -fx.r,
          marginTop: -fx.r,
          ['--nfx-hue' as string]: fx.hue,
        }}
      />
      <span
        className="navfx-ring"
        style={{ left: fx.x, top: fx.y, ['--nfx-hue' as string]: fx.hue }}
      />
      <div className="navfx-copy" style={{ ['--nfx-hue' as string]: fx.hue }}>
        <span className="navfx-kicker">DISCIPLINE</span>
        <span className="navfx-name">{fx.discipline}</span>
        <span className="navfx-meta">
          {fx.en}
          <i />
          {fx.count} CARDS
        </span>
      </div>
    </div>
  )
}
