import { useCallback, useEffect, useState } from 'react'
import {
  canFullscreen,
  enterFullscreen,
  exitFullscreen,
  inAppBrowser,
  isFullscreen,
  isStandalone,
  onFullscreenChange,
  readPref,
  writePref,
} from '../lib/immersive'

/**
 * 全屏（沉浸）控制。
 *
 * 三种形态，各自给当下唯一能成立的东西，不做「点了没反应」的假按钮：
 * 1. 已经装到主屏幕（standalone / fullscreen）→ 什么都不显示，本身就是全屏窗口。
 * 2. 浏览器支持 Fullscreen API（Android / 桌面 / iPad）→ 一个发丝线小按钮，一键收起浏览器外壳。
 * 3. iPhone Safari、微信等无法全屏的环境 → 同一个位置换成「怎么才能全屏」的说明板。
 */
export default function Immersive() {
  /** 首帧先按「已全屏」处理：避免 PWA 里闪一下按钮再消失 */
  const [standalone, setStandalone] = useState(true)
  const [supported, setSupported] = useState(false)
  const [active, setActive] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [host, setHost] = useState<string | null>(null)

  useEffect(() => {
    setStandalone(isStandalone())
    setSupported(canFullscreen())
    setActive(isFullscreen())
    setHost(inAppBrowser())
    return onFullscreenChange(setActive)
  }, [])

  /**
   * 上次主动进过全屏 → 本次打开后第一次触摸就把全屏续上。
   * 必须是「用户手势的同步栈」：pointerdown 里直接调，不能等 await / setTimeout。
   */
  useEffect(() => {
    if (!supported || standalone || !readPref() || active) return
    const once = () => {
      void enterFullscreen()
    }
    window.addEventListener('pointerdown', once, { once: true, capture: true })
    return () => window.removeEventListener('pointerdown', once, { capture: true })
  }, [supported, standalone, active])

  const toggle = useCallback(async () => {
    if (isFullscreen()) {
      writePref(false)
      await exitFullscreen()
      return
    }
    if (!supported) {
      setSheet(true)
      return
    }
    const ok = await enterFullscreen()
    if (ok) writePref(true)
    else setSheet(true)
  }, [supported])

  if (standalone) return null

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)

  return (
    <>
      <button
        type="button"
        className={`im-btn${active ? ' is-on' : ''}`}
        onClick={toggle}
        aria-label={active ? '退出全屏' : '全屏'}
        title={
          supported
            ? active
              ? '退出全屏'
              : '全屏（隐藏浏览器工具栏）'
            : '查看如何全屏'
        }
      >
        <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
          {active ? (
            <path
              d="M4.6 1.4v3.2H1.4M7.4 1.4v3.2h3.2M4.6 10.6V7.4H1.4M7.4 10.6V7.4h3.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          ) : (
            <path
              d="M1.4 4.6V1.4h3.2M10.6 4.6V1.4H7.4M1.4 7.4v3.2h3.2M10.6 7.4v3.2H7.4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          )}
        </svg>
        <span>{active ? '退出全屏' : '全屏'}</span>
      </button>

      {sheet && (
        <div className="im-sheet" role="dialog" aria-label="如何全屏">
          <div className="im-sheet-head">
            <span className="im-sheet-tag">FULLSCREEN</span>
            <button type="button" className="im-sheet-close" onClick={() => setSheet(false)} aria-label="关闭">
              ✕
            </button>
          </div>
          <p>
            {host
              ? `当前是${host}内置浏览器，网页无法隐藏它的工具栏。`
              : isIOS
                ? 'iPhone 的 Safari 不向网页开放全屏接口，地址栏无法由页面隐藏。'
                : '这个浏览器没有提供全屏接口。'}
          </p>
          <p className="im-sheet-alt">把它添加到主屏幕，就会以全屏窗口启动：</p>
          <ol>
            {host ? <li>点右上角「···」，选「在浏览器打开」</li> : null}
            <li>点浏览器的「分享 / 菜单」</li>
            <li>选「添加到主屏幕」</li>
            <li>从主屏图标打开</li>
          </ol>
          <button type="button" className="im-sheet-ok" onClick={() => setSheet(false)}>
            知道了
          </button>
        </div>
      )}
    </>
  )
}
