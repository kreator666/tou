import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useEffect, useState } from 'react'
import PtIcon from '@/components/PtIcon'
import { useTheme } from '@/themes'
import { getCurrentTabIndex, syncTabBarSelected, TAB_LIST, TAB_SELECTED_EVENT } from './tabs'
import './index.scss'

export default function CustomTabBar() {
  const { theme, themeId, themeClass, themeStyle } = useTheme()
  const [selected, setSelected] = useState(getCurrentTabIndex())

  useDidShow(() => {
    setSelected(getCurrentTabIndex())
  })

  useEffect(() => {
    const handler = (index: number) => setSelected(index)
    Taro.eventCenter.on(TAB_SELECTED_EVENT, handler)
    return () => {
      Taro.eventCenter.off(TAB_SELECTED_EVENT, handler)
    }
  }, [])

  const handleSwitch = (index: number) => {
    const target = TAB_LIST[index]
    if (!target || index === selected) return
    syncTabBarSelected(index)
    Taro.switchTab({ url: `/${target.pagePath}` })
  }

  return (
    <View
      className={`pt-tabbar ${themeClass}`}
      style={themeStyle}
      data-theme={themeId}
      aria-label='主导航'
    >
      {TAB_LIST.map((tab, index) => {
        const active = index === selected
        return (
          <View
            key={tab.pagePath}
            className={`pt-tabbar__item ${active ? 'pt-tabbar__item--active' : ''}`}
            onClick={() => handleSwitch(index)}
            aria-label={tab.text}
          >
            <PtIcon
              name={tab.icon}
              size={36}
              color={active ? theme.vars['--tab-ink'] : theme.vars['--supporting']}
            />
            <Text className='pt-tabbar__label'>{tab.text}</Text>
          </View>
        )
      })}
    </View>
  )
}
