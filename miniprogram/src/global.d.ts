/// <reference types="@tarojs/taro" />

declare module '*.png'
declare module '*.gif'
declare module '*.jpg'
declare module '*.jpeg'
declare module '*.svg'
declare module '*.css'
declare module '*.less'
declare module '*.scss'
declare module '*.sass'
declare module '*.styl'

declare namespace NodeJS {
  interface ProcessEnv {
    /** Node 环境 */
    NODE_ENV: 'development' | 'production' | 'test'
    /** 当前构建的平台 */
    TARO_ENV:
      | 'weapp'
      | 'swan'
      | 'alipay'
      | 'h5'
      | 'rn'
      | 'tt'
      | 'qq'
      | 'jd'
    /** API 基础地址 */
    TARO_APP_API_BASE?: string
    /** mock 开关，'false' 关闭 */
    TARO_APP_MOCK?: string
    /** 支付 mock 开关：'true' 时 order-confirm 走 mock-pay，默认（未设置）为真实微信支付 */
    TARO_APP_PAY_MOCK?: string
  }
}
