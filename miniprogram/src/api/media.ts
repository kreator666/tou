// 媒体上传接口：POST /api/media/uploads（multipart file + type）
// 后端已实现图片落盘 data/uploads 并返回 {media_id, url, type}（url 为 /uploads/** 相对路径）
// 注意：uploadFile 是独立通道，不走 request.ts 的 JSON 封装
import Taro from '@tarojs/taro'
import { API_BASE, MOCK_ENABLED } from '@/config'
import { getToken } from './request'
import { ApiEnvelope } from './types'

export interface UploadResult {
  media_id?: number
  url: string
  type: string
}

/**
 * 上传图片（头像/封面等）。
 * - filePath：Taro.chooseImage 返回的临时路径（H5 为 blob URL）
 * - type：media 类型，头像传 'avatar'
 * - mock 模式：不发真实请求，直接返回临时路径作为 URL（会话内可预览；
 *   刷新后临时路径失效，像素化加载失败会自动降级为随机像素小人，流程不断）
 */
export async function uploadImage(filePath: string, type = 'avatar'): Promise<UploadResult> {
  if (MOCK_ENABLED) {
    await new Promise((r) => setTimeout(r, 300))
    return { url: filePath, type }
  }
  const token = getToken()
  const res = await Taro.uploadFile({
    url: `${API_BASE}/media/uploads`,
    filePath,
    name: 'file', // 后端 @RequestParam("file")
    formData: { type },
    header: token ? { Authorization: `Bearer ${token}` } : {},
  })
  let envelope: ApiEnvelope<UploadResult>
  try {
    envelope = JSON.parse(res.data)
  } catch {
    Taro.showToast({ title: '上传响应异常', icon: 'none' })
    throw new Error('upload response parse failed')
  }
  if (envelope.code === 0) return envelope.data
  Taro.showToast({ title: envelope.message || '上传失败', icon: 'none' })
  throw new Error(envelope.message || 'upload failed')
}
