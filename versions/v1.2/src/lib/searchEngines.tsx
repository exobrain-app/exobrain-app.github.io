import type { ReactNode } from 'react'

/**
 * 外部检索入口（零外部资源请求：图标全部内联 SVG）
 *
 * 唯一消费点：`components/CardPanel.tsx` 详情卡底部的检索徽章行
 * （脑图视图与博物馆视图共用同一张卡片）。
 *
 * url 接收**已 encodeURIComponent 的查询串**，调用方传
 * `encodeURIComponent(card.title_en || card.title)`。
 */

export type SearchEngineId = 'wiki' | 'bing' | 'google' | 'zhihu' | 'baidu'

export type SearchEngine = {
  label: string
  icon: SearchEngineId
  url: (q: string) => string
}

/** 各平台 logo（内联 SVG） */
export const SEARCH_ICONS: Record<SearchEngineId, ReactNode> = {
  wiki: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <text
        x="12"
        y="17.8"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="19"
        fontWeight="700"
        fill="currentColor"
      >
        W
      </text>
    </svg>
  ),
  bing: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {/* Bing 标识本质是一个倾斜的粗体 b，用斜体字形 + 品牌青最接近 */}
      <text
        x="11.2"
        y="18"
        textAnchor="middle"
        fontFamily="'Segoe UI', Archivo, system-ui, sans-serif"
        fontSize="19"
        fontWeight="800"
        fontStyle="italic"
        fill="#0b7f74"
      >
        b
      </text>
    </svg>
  ),
  google: (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M45.1 24.5c0-1.6-.14-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2.1 5-4.4 6.6l7.1 5.5c4.2-3.9 6.6-9.6 6.6-16.1Z"
      />
      <path
        fill="#34A853"
        d="M24 46c5.9 0 10.9-1.9 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.3-9l-7.3 5.6C7.9 41 15.3 46 24 46Z"
      />
      <path
        fill="#FBBC05"
        d="M11.7 28.2c-.5-1.4-.8-2.8-.8-4.2s.3-2.9.8-4.2l-7.3-5.7C2.9 17.2 2 20.5 2 24s.9 6.8 2.4 9.9l7.3-5.7Z"
      />
      <path
        fill="#EA4335"
        d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 30 2 24 2 15.3 2 7.9 7 4.4 14.1l7.3 5.7c1.8-5.2 6.6-9 12.3-9Z"
      />
    </svg>
  ),
  /* 知乎品牌标记＝蓝底白「知」，没有无底色的图形字标，故保留圆角蓝块 */
  zhihu: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1.4" y="1.4" width="21.2" height="21.2" rx="5.5" fill="#0084FF" />
      <text
        x="12"
        y="17"
        textAnchor="middle"
        fontFamily="'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif"
        fontSize="13.5"
        fontWeight="700"
        fill="#fff"
      >
        知
      </text>
    </svg>
  ),
  baidu: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="#2932E1">
      <ellipse cx="12" cy="16.2" rx="5.3" ry="4.2" />
      <ellipse cx="5.9" cy="10.2" rx="2" ry="2.5" transform="rotate(-16 5.9 10.2)" />
      <ellipse cx="9.9" cy="7" rx="2" ry="2.6" transform="rotate(-6 9.9 7)" />
      <ellipse cx="14.3" cy="7.2" rx="2" ry="2.6" transform="rotate(7 14.3 7.2)" />
      <ellipse cx="18.2" cy="10.4" rx="1.9" ry="2.4" transform="rotate(16 18.2 10.4)" />
    </svg>
  ),
}

/** 快捷检索入口（按卡片英文标题检索，缺省回退中文标题） */
export const SEARCH_ENGINES: SearchEngine[] = [
  {
    label: '维基百科',
    icon: 'wiki',
    url: (q: string) => `https://zh.wikipedia.org/wiki/Special:Search?search=${q}`,
  },
  { label: 'Bing', icon: 'bing', url: (q: string) => `https://www.bing.com/search?q=${q}` },
  { label: 'Google', icon: 'google', url: (q: string) => `https://www.google.com/search?q=${q}` },
  {
    label: '知乎',
    icon: 'zhihu',
    url: (q: string) => `https://www.zhihu.com/search?type=content&q=${q}`,
  },
  { label: '百度', icon: 'baidu', url: (q: string) => `https://www.baidu.com/s?wd=${q}` },
]

/** 统一构造查询串 */
export const searchQuery = (titleEn: string | undefined, title: string) =>
  encodeURIComponent(titleEn || title)
