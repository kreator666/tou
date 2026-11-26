import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 开发服务器:/api 代理到本地后端(Spring Boot, 8080);
// mock 模式(VITE_USE_MOCK=true)下不依赖后端,代理仅作兜底
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      // 头像等上传文件由后端 /uploads/** 提供,开发环境同样代理
      '/uploads': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2018',
  },
})
