// 生产环境配置
// TARO_APP_* 变量说明见 dev.ts：必须显式声明才会被静态替换
export default {
  env: {
    NODE_ENV: '"production"',
  },
  defineConstants: {
    // baseConfig.defineConstants 的兜底是空串且优先级更高，这里必须同名覆盖：
    // 否则体验版/正式版会把 src/config 的 localhost 默认值打包进去，真机全部「网络异常」
    'process.env.TARO_APP_API_BASE': JSON.stringify(process.env.TARO_APP_API_BASE || 'https://comedyclaw.cn/api'),
    'process.env.TARO_APP_MOCK': JSON.stringify(process.env.TARO_APP_MOCK || ''),
  },
  mini: {},
  h5: {
    // 生产环境如需打包 H5 可在此配置
  },
}
