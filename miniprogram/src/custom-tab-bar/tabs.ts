import Taro from '@tarojs/taro'
import { IconName } from '@/components/PtIcon'

export interface TabItem {
  pagePath: string
  text: string
  icon: IconName
}

export const TAB_LIST: TabItem[] = [
  { pagePath: 'pages/profile/index', text: '名片', icon: 'nav-card' },
  { pagePath: 'pages/holder/index', text: '名片夹', icon: 'nav-holder' },
  { pagePath: 'pages/workshop/index', text: '名片工坊', icon: 'nav-workshop' },
  { pagePath: 'pages/mine/index', text: '我的', icon: 'nav-account' },
]

export const TAB_SELECTED_EVENT = 'ptTabBarSelected'

export function getCurrentTabIndex(): number {
  const route = Taro.getCurrentInstance().router?.path?.replace(/^\//, '') || ''
  const idx = TAB_LIST.findIndex((t) => route === t.pagePath || route.startsWith(`${t.pagePath}?`))
  return idx >= 0 ? idx : 0
}

/** 各 Tab 页 useDidShow 时调用，同步自定义 TabBar 的选中项 */
export function syncTabBarSelected(index: number) {
  Taro.eventCenter.trigger(TAB_SELECTED_EVENT, index)
}
