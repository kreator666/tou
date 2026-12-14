// H5 端 Taro router 对 tabBar.custom=true 不自动挂载导航，这里在 Tab 页内渲染自定义 TabBar
import CustomTabBar from '@/custom-tab-bar'

export default function H5TabBar() {
  return <CustomTabBar />
}
