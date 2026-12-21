import path from 'path'
import { defineConfig } from '@tarojs/cli'
import devConfig from './dev'
import prodConfig from './prod'

// Taro 构建配置：目标平台 weapp，设计稿宽度 750，SCSS 支持
export default defineConfig(async (merge) => {
  const baseConfig = {
    projectName: 'tou-miniprogram',
    date: '2026-11-25',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
    },
    sourceRoot: 'src',
    // 双端产物分目录：weapp -> dist/（开发者工具导入），h5 -> dist-h5/（静态托管）
    outputRoot: process.env.TARO_ENV === 'h5' ? 'dist-h5' : 'dist',
    // TARO_APP_* 无条件注入产物：未设置时替换为空串（走 src/config 里的默认值分支）。
    // 缺了这层，未设置的变量会以 process.env.XXX 字面量残留在产物里，
    // 浏览器运行时 process is not defined，整个应用白屏
    defineConstants: {
      'process.env.TARO_APP_API_BASE': JSON.stringify(process.env.TARO_APP_API_BASE || ''),
      'process.env.TARO_APP_MOCK': JSON.stringify(process.env.TARO_APP_MOCK || ''),
      'process.env.TARO_APP_PAY_MOCK': JSON.stringify(process.env.TARO_APP_PAY_MOCK || ''),
      'process.env.TARO_APP_SHARE_BASE': JSON.stringify(process.env.TARO_APP_SHARE_BASE || ''),
    },
    // '@' 别名指向 src（与 tsconfig paths 一致）
    alias: {
      '@': path.resolve(__dirname, '..', 'src'),
    },
    plugins: [],
    copy: {
      patterns: [],
      options: {},
    },
    framework: 'react',
    compiler: 'webpack5',
    cache: {
      enable: false,
    },
    mini: {
      postcss: {
        pxtransform: {
          enable: true,
          config: {},
        },
        cssModules: {
          enable: false,
        },
      },
    },
    h5: {
      // 部署子路径时用 TARO_PUBLIC_PATH 覆盖（如 TARO_PUBLIC_PATH=/tou-app/ pnpm build:h5）
      publicPath: process.env.TARO_PUBLIC_PATH || '/',
      staticDirectory: 'static',
      // hash 路由：刷新/直链不依赖服务端 rewrite，静态托管即可用
      router: {
        mode: 'hash',
      },
      devServer: {
        // 5180：避开 h5/ 落地页 5173、admin/ 5174
        port: 5180,
        // 浏览器扩展（如 Phantom 钱包 evmAsk.js）注入页面时抛的错与本应用无关，
        // 过滤掉避免错误弹层误报；应用自身错误照常弹出
        client: {
          overlay: {
            runtimeErrors: (error: Error) =>
              !/chrome-extension|evmAsk|inpage\.js/i.test(
                String(error?.stack || error?.message || error)
              ),
          },
        },
        // H5 dev 下 /api 走相对路径，由 devServer 代理到本地后端，免跨域
        proxy: {
          '/api': {
            target: 'http://localhost:8080',
            changeOrigin: true,
          },
          // 上传的头像等静态资源（后端 /uploads/** 磁盘映射）
          '/uploads': {
            target: 'http://localhost:8080',
            changeOrigin: true,
          },
        },
      },
      postcss: {
        autoprefixer: {
          enable: true,
          config: {},
        },
        cssModules: {
          enable: false,
        },
      },
    },
  }
  if (process.env.NODE_ENV === 'development') {
    return merge({}, baseConfig, devConfig)
  }
  return merge({}, baseConfig, prodConfig)
})
