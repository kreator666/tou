// 生产环境配置
// TARO_APP_* 变量说明见 dev.ts：必须显式声明才会被静态替换
export default {
  env: {
    NODE_ENV: '"production"',
    TARO_APP_API_BASE: JSON.stringify(process.env.TARO_APP_API_BASE || ''),
    TARO_APP_MOCK: JSON.stringify(process.env.TARO_APP_MOCK || ''),
  },
  defineConstants: {},
  mini: {},
  h5: {
    // 生产环境如需打包 H5 可在此配置
  },
}
