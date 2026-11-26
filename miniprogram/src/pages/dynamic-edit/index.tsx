// 动态展示区编辑页（ADR-010）：动态模板（生成式艺术）/ 上传视频 两种方式
// 1. 动态模板：4 款模板网格（缩略图渲染静态首帧），背景由算法根据名字生成，独一无二；
//    装饰编辑（拖动/缩放/删除，≤10 个，存 dynamic_config.decorations 顶层）
// 2. 上传视频：chooseVideo → 校验 ≤15s/≤20MB → uploadFile type=video → 预览；可配封面
// 历史 mode='canvas' 数据按默认模板 flow-ink 渲染，保存时写 mode:'template'。
import { View, Text, Button, Video } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useRef, useState } from 'react'
import { getMyProfile, updateProfile } from '@/api/profile'
import { uploadImage } from '@/api/media'
import { DynamicConfig, DynamicDecoration, Profile } from '@/api/types'
import TemplateStage from '@/components/TemplateStage'
import DecorationLayer from '@/components/DecorationLayer'
import ThemeRoot from '@/components/ThemeRoot'
import { TEMPLATES, getTemplate, templateAccent } from '@/dynamic/templates'
import { DECORATIONS, decorationDataUri } from '@/dynamic/decorations'
import { resolveMediaUrl } from '@/config'
import { requireAuth } from '@/utils/auth'
import { IS_H5 } from '@/utils/canvas'
import './index.scss'

/** 编辑页方式（canvas 历史数据并入 template） */
type EditMode = 'template' | 'video'

const MODE_TABS: { key: EditMode; label: string }[] = [
  { key: 'template', label: '动态模板' },
  { key: 'video', label: '上传视频' },
]

const MAX_VIDEO_DURATION = 15 // 秒
const MAX_VIDEO_SIZE = 20 * 1024 * 1024 // 20MB
const MAX_DECORATIONS = 10
const DECOR_BASE = 28 // 装饰基准边长 px（scale=1）

export default function DynamicEditPage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [mode, setMode] = useState<EditMode>('template')
  const [videoUrl, setVideoUrl] = useState('')
  const [posterUrl, setPosterUrl] = useState('')
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id)
  const [decorations, setDecorations] = useState<DynamicDecoration[]>([])
  const [selected, setSelected] = useState(-1)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  // 预览舞台 rect（装饰拖拽坐标换算；touch/mouse 统一 clientX/Y - rect）
  const stageId = useMemo(() => `dyn-stage-${Math.random().toString(36).slice(2, 10)}`, [])
  const stageRect = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const dragRef = useRef<{ idx: number } | null>(null)

  useDidShow(async () => {
    if (!requireAuth()) return
    const p = await getMyProfile()
    if (!p) {
      Taro.showToast({ title: '请先创建名片', icon: 'none' })
      setTimeout(() => Taro.navigateBack(), 600)
      return
    }
    setProfile(p)
    // 回显已有配置（mode='canvas'/null 历史数据 → 默认模板 flow-ink；旧模板 id 由 getTemplate 映射）
    const cfg = p.dynamic_config
    if (cfg?.mode === 'video') {
      setMode('video')
      setVideoUrl(cfg.video_url || '')
      setPosterUrl(cfg.poster_url || '')
      setDecorations(cfg.decorations || [])
      if (cfg.template_id) setTemplateId(getTemplate(cfg.template_id).id)
    } else {
      setMode('template')
      setTemplateId(getTemplate(cfg?.template_id).id)
      setDecorations(cfg?.decorations || [])
      setVideoUrl(cfg?.video_url || '')
      setPosterUrl(cfg?.poster_url || '')
    }
    setTimeout(measureStage, 200)
  })

  const measureStage = () => {
    Taro.createSelectorQuery()
      .select(`#${stageId}`)
      .boundingClientRect()
      .exec((res) => {
        const r = res?.[0]
        if (r) stageRect.current = { left: r.left, top: r.top, width: r.width, height: r.height }
      })
  }

  // ---- 视频上传（duration≤15s、≤20MB 前端校验） ----
  const handleChooseVideo = async () => {
    if (uploading) return
    let filePath = ''
    let duration = 0
    let size = 0
    try {
      const res = await Taro.chooseVideo({ sourceType: ['album'], compressed: true })
      filePath = res.tempFilePath
      duration = res.duration || 0
      size = res.size || 0
    } catch {
      return // 用户取消
    }
    // H5 端 chooseVideo 可能不返回 duration/size：读 video metadata / blob 兜底
    if (IS_H5 && (!duration || !size)) {
      const meta = await probeVideo(filePath)
      duration = duration || meta.duration
      size = size || meta.size
    }
    if (duration > MAX_VIDEO_DURATION) {
      Taro.showToast({ title: `视频不能超过 ${MAX_VIDEO_DURATION} 秒`, icon: 'none' })
      return
    }
    if (size > MAX_VIDEO_SIZE) {
      Taro.showToast({ title: '视频不能超过 20MB', icon: 'none' })
      return
    }
    setUploading(true)
    Taro.showLoading({ title: '上传视频中…' })
    try {
      const { url } = await uploadImage(filePath, 'video')
      setVideoUrl(url)
      Taro.showToast({ title: '视频已上传', icon: 'success' })
    } catch {
      // toast 已在 uploadImage 内处理
    } finally {
      Taro.hideLoading()
      setUploading(false)
    }
  }

  /** 上传封面图（poster_url，复用图片上传） */
  const handleChoosePoster = async () => {
    if (uploading) return
    let filePath = ''
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      filePath = res.tempFilePaths[0]
    } catch {
      return
    }
    setUploading(true)
    Taro.showLoading({ title: '上传封面…' })
    try {
      const { url } = await uploadImage(filePath, 'poster')
      setPosterUrl(url)
      Taro.showToast({ title: '封面已上传', icon: 'success' })
    } catch {
      // toast 已在 uploadImage 内处理
    } finally {
      Taro.hideLoading()
      setUploading(false)
    }
  }

  // ---- 装饰编辑 ----
  const accent = templateAccent(getTemplate(templateId))

  const addDecoration = (id: string) => {
    if (decorations.length >= MAX_DECORATIONS) {
      Taro.showToast({ title: `最多 ${MAX_DECORATIONS} 个装饰`, icon: 'none' })
      return
    }
    setDecorations((list) => [...list, { id, x: 0.5, y: 0.5, scale: 1 }])
    setSelected(decorations.length)
  }

  const updateSelected = (patch: Partial<DynamicDecoration>) => {
    setDecorations((list) => list.map((d, i) => (i === selected ? { ...d, ...patch } : d)))
  }

  const scaleSelected = (factor: number) => {
    const d = decorations[selected]
    if (!d) return
    const next = Math.min(2, Math.max(0.5, d.scale * factor))
    updateSelected({ scale: Math.round(next * 100) / 100 })
  }

  const removeSelected = () => {
    setDecorations((list) => list.filter((_, i) => i !== selected))
    setSelected(-1)
  }

  // ---- 舞台拖拽（touch + H5 mouse，坐标统一 clientX/Y - rect） ----
  const getPoint = (e: any) => {
    const t = e.touches?.[0] || e.changedTouches?.[0] || e
    return {
      x: (t.clientX ?? 0) - stageRect.current.left,
      y: (t.clientY ?? 0) - stageRect.current.top,
    }
  }

  const onStageTouchStart = (e: any) => {
    if (mode !== 'template') return
    measureStage()
    const { x, y } = getPoint(e)
    const { width: W, height: H } = stageRect.current
    // 命中检测：倒序（后添加的优先）
    for (let i = decorations.length - 1; i >= 0; i--) {
      const d = decorations[i]
      const r = ((DECOR_BASE * d.scale) / 2 + 8)
      if (Math.abs(x - d.x * W) <= r && Math.abs(y - d.y * H) <= r) {
        setSelected(i)
        dragRef.current = { idx: i }
        return
      }
    }
    setSelected(-1)
  }

  const onStageTouchMove = (e: any) => {
    const drag = dragRef.current
    if (!drag) return
    if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
    const { x, y } = getPoint(e)
    const { width: W, height: H } = stageRect.current
    if (!W || !H) return
    const nx = Math.min(1, Math.max(0, x / W))
    const ny = Math.min(1, Math.max(0, y / H))
    setDecorations((list) =>
      list.map((d, i) => (i === drag.idx ? { ...d, x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 } : d))
    )
  }

  const onStageTouchEnd = () => {
    dragRef.current = null
  }

  // ---- 保存 ----
  const handleSave = async () => {
    if (!profile) return
    if (mode === 'video' && !videoUrl) {
      Taro.showToast({ title: '请先上传视频', icon: 'none' })
      return
    }
    const config: DynamicConfig = { mode, decorations }
    if (mode === 'video') {
      config.video_url = videoUrl
      if (posterUrl) config.poster_url = posterUrl
    } else {
      // 动态模板：统一写 mode:'template'（canvas 历史数据保存后升级）
      config.template_id = templateId
    }
    setSaving(true)
    try {
      await updateProfile(profile.profile_id, { dynamic_config: config })
      Taro.showToast({ title: '已保存', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 400)
    } catch {
      // toast 已在 request 层处理
    } finally {
      setSaving(false)
    }
  }

  return (
    <ThemeRoot>
      <View className='dynamic-edit'>
        {/* 预览舞台（16:10，与名片页动态区一致） */}
        <View
          id={stageId}
          className='dynamic-edit__stage'
          onTouchStart={onStageTouchStart}
          onTouchMove={onStageTouchMove}
          onTouchEnd={onStageTouchEnd}
          {...(IS_H5
            ? { onMouseDown: onStageTouchStart, onMouseMove: onStageTouchMove, onMouseUp: onStageTouchEnd }
            : {})}
        >
          {mode === 'video' &&
            (videoUrl ? (
              <Video
                className='dynamic-edit__video'
                src={resolveMediaUrl(videoUrl)}
                poster={posterUrl ? resolveMediaUrl(posterUrl) : undefined}
                muted
                autoplay
                loop
                controls={false}
                objectFit='cover'
              />
            ) : (
              <View className='dynamic-edit__center'>
                <Text className='text-secondary'>尚未上传视频</Text>
              </View>
            ))}
          {mode === 'template' && (
            <TemplateStage
              templateId={templateId}
              avatar={profile?.avatar}
              name={profile?.display_name || ''}
              title={profile?.title}
            />
          )}
          {/* 装饰层：template 模式可交互（拖拽/点选），其余模式仅展示 */}
          {mode === 'template' ? (
            <View className='dynamic-edit__decor-edit'>
              {decorations.map((d, i) => (
                <View
                  key={`${d.id}-${i}`}
                  className={`dynamic-edit__decor ${selected === i ? 'dynamic-edit__decor--active' : ''}`}
                  style={{
                    left: `${d.x * 100}%`,
                    top: `${d.y * 100}%`,
                    width: `${DECOR_BASE}px`,
                    height: `${DECOR_BASE}px`,
                    transform: `translate(-50%, -50%) scale(${d.scale})`,
                    backgroundImage: `url("${decorationDataUri(d.id, accent)}")`,
                  }}
                />
              ))}
            </View>
          ) : (
            <DecorationLayer decorations={decorations} color={accent} baseSize={DECOR_BASE} />
          )}
        </View>

        {/* 方式 tab */}
        <View className='dynamic-edit__tabs'>
          {MODE_TABS.map((t) => (
            <Text
              key={t.key}
              className={`dynamic-edit__tab ${mode === t.key ? 'dynamic-edit__tab--active' : ''}`}
              onClick={() => setMode(t.key)}
            >
              {t.label}
            </Text>
          ))}
        </View>

        {/* 视频配置 */}
        {mode === 'video' && (
          <View className='card'>
            <Text className='text-title'>上传视频</Text>
            <Text className='text-secondary dynamic-edit__desc'>
              支持 mp4/mov/webm，≤20MB、≤15 秒；名片页静音循环播放。
            </Text>
            {videoUrl && (
              <View className='dynamic-edit__video-meta'>
                <Text className='text-secondary'>当前视频：…{videoUrl.slice(-24)}</Text>
              </View>
            )}
            <Button className='btn btn--ghost dynamic-edit__btn' disabled={uploading} onClick={handleChooseVideo}>
              {uploading ? '上传中…' : videoUrl ? '更换视频' : '选择视频'}
            </Button>
            <Button className='btn btn--ghost dynamic-edit__btn' disabled={uploading} onClick={handleChoosePoster}>
              {posterUrl ? '更换封面图（可选）' : '上传封面图（可选）'}
            </Button>
          </View>
        )}

        {/* 模板配置 */}
        {mode === 'template' && (
          <>
            <View className='card'>
              <Text className='text-title'>动态模板</Text>
              <Text className='text-secondary dynamic-edit__desc'>
                背景由算法根据你的名字生成，独一无二；叠加你的特征卡通小人与名字头衔。
              </Text>
              <View className='dynamic-edit__tpl-grid'>
                {TEMPLATES.map((t) => (
                  <View
                    key={t.id}
                    className={`dynamic-edit__tpl ${templateId === t.id ? 'dynamic-edit__tpl--active' : ''}`}
                    onClick={() => setTemplateId(t.id)}
                  >
                    {/* 缩略图：静态首帧（step 30 帧后绘制一次） */}
                    <View className='dynamic-edit__tpl-thumb'>
                      <TemplateStage templateId={t.id} avatar={profile?.avatar} name={profile?.display_name || ''} title={profile?.title} staticFrame />
                    </View>
                    <Text className='dynamic-edit__tpl-name'>{t.name}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View className='card'>
              <View className='row--between'>
                <Text className='text-title'>装饰（{decorations.length}/{MAX_DECORATIONS}）</Text>
                <Text className='text-secondary dynamic-edit__desc-inline'>点图标添加，画布上拖动</Text>
              </View>
              <View className='dynamic-edit__decor-lib'>
                {DECORATIONS.map((d) => (
                  <View
                    key={d.id}
                    className='dynamic-edit__decor-item'
                    onClick={() => addDecoration(d.id)}
                  >
                    <View
                      className='dynamic-edit__decor-icon'
                      style={{ backgroundImage: `url("${decorationDataUri(d.id, accent)}")` }}
                    />
                    <Text className='dynamic-edit__decor-name'>{d.name}</Text>
                  </View>
                ))}
              </View>
              {/* 选中装饰操作条 */}
              {selected >= 0 && decorations[selected] && (
                <View className='dynamic-edit__decor-bar'>
                  <Text className='dynamic-edit__decor-bar-label'>
                    {DECORATIONS.find((d) => d.id === decorations[selected].id)?.name} ×{decorations[selected].scale.toFixed(2)}
                  </Text>
                  <Button className='btn btn--ghost dynamic-edit__bar-btn' onClick={() => scaleSelected(1.2)}>
                    放大
                  </Button>
                  <Button className='btn btn--ghost dynamic-edit__bar-btn' onClick={() => scaleSelected(1 / 1.2)}>
                    缩小
                  </Button>
                  <Button className='btn btn--danger dynamic-edit__bar-btn' onClick={removeSelected}>
                    删除
                  </Button>
                </View>
              )}
            </View>
          </>
        )}

        <View className='dynamic-edit__footer'>
          <Button className={`btn btn--primary ${saving ? 'btn--disabled' : ''}`} disabled={saving} onClick={handleSave}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}

/** H5 端读取视频 metadata（duration）与 blob 大小 */
function probeVideo(filePath: string): Promise<{ duration: number; size: number }> {
  return new Promise((resolve) => {
    const out = { duration: 0, size: 0 }
    let settled = false
    const done = () => {
      if (!settled) {
        settled = true
        resolve(out)
      }
    }
    try {
      const v = document.createElement('video')
      v.preload = 'metadata'
      v.onloadedmetadata = () => {
        out.duration = v.duration || 0
        done()
      }
      v.onerror = () => done()
      v.src = filePath
    } catch {
      done()
    }
    fetch(filePath)
      .then((r) => r.blob())
      .then((b) => {
        out.size = b.size
        done()
      })
      .catch(() => done())
    setTimeout(done, 3000) // 兜底 3s
  })
}
