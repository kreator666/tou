// 开发环境配置
// 注意：TARO_APP_* 变量必须在此声明才会被 DefinePlugin 静态替换，
// 否则浏览器/小程序运行时没有 process 对象会直接 ReferenceError。
// 值取自 shell 环境变量（如 TARO_APP_MOCK=false pnpm dev:h5），缺省为空串走代码内默认值。
export default {
  env: {
    NODE_ENV: '"development"',
    TARO_APP_API_BASE: JSON.stringify(process.env.TARO_APP_API_BASE || ''),
    TARO_APP_MOCK: JSON.stringify(process.env.TARO_APP_MOCK || ''),
  },
  defineConstants: {},
  mini: {},
  h5: {},
}
