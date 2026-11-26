// 设置页：隐私说明 + 退出登录
import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { clearToken } from '@/api/request'
import ThemeRoot from '@/components/ThemeRoot'
import './index.scss'

export default function SettingsPage() {
  /** 退出登录：清除 JWT 与本地状态，回登录页 */
  const handleLogout = () => {
    Taro.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (!res.confirm) return
        clearToken()
        Taro.reLaunch({ url: '/pages/login/index' })
      },
    })
  }

  return (
    <ThemeRoot>
      <View className='settings-page'>
        <View className='card'>
          <Text className='text-title'>隐私说明</Text>
          <Text className='settings-page__paragraph'>
            1. 名片字段支持「公开 / 仅联系人 / 私密」三级可见性，访客仅能查看你授权的字段。
          </Text>
          <Text className='settings-page__paragraph'>
            2. NFC 透卡仅写入名片短链（约 35 字节），不包含手机号等敏感信息；挂失后短链立即失效。
          </Text>
          <Text className='settings-page__paragraph'>
            3. 收货地址脱敏存储，仅用于订单履约；支付信息由微信支付处理，平台不保存。
          </Text>
          <Text className='settings-page__paragraph'>
            4. 触碰访问数据仅用于访问漏斗统计，不关联访客个人身份。
          </Text>
        </View>

        <View className='settings-page__footer'>
          <Button className='btn btn--danger' onClick={handleLogout}>
            退出登录
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}
