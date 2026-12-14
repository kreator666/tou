// 兼容旧路由：统一重定向到 V7 动态名片编辑器
import { View, Text } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useEffect } from 'react'
import ThemeRoot from '@/components/ThemeRoot'
import './index.scss'

export default function DynamicEditRedirectPage() {
  const router = useRouter()

  useEffect(() => {
    const id = router.params?.id
    const url = id ? `/pages/card-editor/index?id=${id}` : '/pages/card-editor/index?new=1'
    Taro.redirectTo({ url })
  }, [router.params?.id])

  return (
    <ThemeRoot>
      <View className='dynamic-edit'>
        <Text className='text-secondary'>正在打开动态名片编辑器…</Text>
      </View>
    </ThemeRoot>
  )
}
