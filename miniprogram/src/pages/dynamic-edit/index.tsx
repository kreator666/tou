// 动态展示区编辑页（ADR-010）：动态模板（生成式艺术）/ 上传视频 两种方式
// 1. 动态模板：8 款模板网格（缩略图渲染静态首帧），背景由算法根据名字生成，独一无二；
//    装饰编辑（拖动/缩放/删除，≤10 个，存 dynamic_config.decorations 顶层）；
//    名字头衔可拖动挪位（存 dynamic_config.text_pos，锚点=名字行中心，缺省=模板默认版式）
// 2. 上传视频：chooseVideo → 校验 ≤15s/≤20MB → uploadFile type=video → 预览；可配封面
// 历史 mode='canvas' 数据按默认模板 flow-ink 渲染，保存时写 mode:'template'。
import { View, Text, Button, Video } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useRef, useState } from 'react'
import { getMyProfile, updateProfile } from '@/api/profile'
import { uploadImage } from '@/api/media'
import { DynamicConfig, DynamicDecoration, DynamicTextPos, Profile } from '@/api/types'
import TemplateStage from '@/components/TemplateStage'
import DecorationLayer from '@/components/DecorationLayer'
import ThemeRoot from '@/components/ThemeRoot'
import { TEMPLATES, getTemplate, templateAccent, DynamicTemplate } from '@/dynamic/templates'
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
  // 名字头衔自定义位置（null=模板默认版式）；textSelected=选中态虚线框
  const [textPos, setTextPos] = useState<DynamicTextPos | null>(null)
  const [textSelected, setTextSelected] = useState(false)
  // 像素小人：显隐 + 自定义位置（null=模板默认摆位）；personSelected=选中态虚线框
  const [showPerson, setShowPerson] = useState(true)
  const [personPos, setPersonPos] = useState<DynamicTextPos | null>(null)
  const [personSelected, setPersonSelected] = useState(false)
  // 舞台尺寸（文字/小人选框渲染用；触摸命中用 stageRect）
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 })

  // 预览舞台 rect（装饰/文字/小人拖拽坐标换算；touch/mouse 统一 clientX/Y - rect）
  const stageId = useMemo(() => `dyn-stage-${Math.random().toString(36).slice(2, 10)}`, [])
  const stageRect = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const dragRef = useRef<{ idx: number } | null>(null)
  const textDragRef = useRef<{ offX: number; offY: number } | null>(null)
  const personDragRef = useRef<{ offX: number; offY: number } | null>(null)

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
      setTextPos(cfg.text_pos ?? null)
      setPersonPos(cfg.person_pos ?? null)
      setShowPerson(cfg.show_person !== false)
      if (cfg.template_id) setTemplateId(getTemplate(cfg.template_id).id)
    } else {
      setMode('template')
      setTemplateId(getTemplate(cfg?.template_id).id)
      setDecorations(cfg?.decorations || [])
      setTextPos(cfg?.text_pos ?? null)
      setPersonPos(cfg?.person_pos ?? null)
      setShowPerson(cfg?.show_person !== false)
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
        if (r) {
          stageRect.current = { left: r.left, top: r.top, width: r.width, height: r.height }
          setStageSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }))
        }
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

  /** 名字头衔文字块几何（用当前舞台 rect；口径与 TemplateStage 绘制一致） */
  const currentTextMetrics = () => {
    const { width: W, height: H } = stageRect.current
    if (!W || !H) return null
    return textBlockMetrics({
      W,
      H,
      name: profile?.display_name || '',
      title: profile?.title,
      tpl: getTemplate(templateId),
      custom: textPos,
    })
  }

  /** 像素小人几何（锚点=小人中心，边长=舞台高×0.5；口径与 TemplateStage 绘制一致） */
  const currentPersonMetrics = () => {
    const { width: W, height: H } = stageRect.current
    if (!W || !H) return null
    return personMetrics(W, H, getTemplate(templateId), personPos)
  }

  const onStageTouchStart = (e: any) => {
    if (mode !== 'template') return
    measureStage()
    const { x, y } = getPoint(e)
    const { width: W, height: H } = stageRect.current
    // 命中检测 1：装饰（画布最上层，倒序——后添加的优先）
    for (let i = decorations.length - 1; i >= 0; i--) {
      const d = decorations[i]
      const r = ((DECOR_BASE * d.scale) / 2 + 8)
      if (Math.abs(x - d.x * W) <= r && Math.abs(y - d.y * H) <= r) {
        setSelected(i)
        setTextSelected(false)
        setPersonSelected(false)
        dragRef.current = { idx: i }
        return
      }
    }
    // 命中检测 2：名字头衔（可拖动挪位；抓取偏移保证拖起瞬间不跳动）
    const m = currentTextMetrics()
    if (m && Math.abs(x - m.bx) <= m.w / 2 + 12 && Math.abs(y - m.by) <= m.h / 2 + 12) {
      setSelected(-1)
      setTextSelected(true)
      setPersonSelected(false)
      textDragRef.current = { offX: m.ax - x, offY: m.ay - y }
      return
    }
    // 命中检测 3：像素小人（显示时可拖动摆位）
    if (showPerson) {
      const pm = currentPersonMetrics()
      if (pm && Math.abs(x - pm.cx) <= pm.S / 2 + 8 && Math.abs(y - pm.cy) <= pm.S / 2 + 8) {
        setSelected(-1)
        setTextSelected(false)
        setPersonSelected(true)
        personDragRef.current = { offX: pm.cx - x, offY: pm.cy - y }
        return
      }
    }
    setSelected(-1)
    setTextSelected(false)
    setPersonSelected(false)
  }

  const onStageTouchMove = (e: any) => {
    const drag = dragRef.current
    if (drag) {
      if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
      const { x, y } = getPoint(e)
      const { width: W, height: H } = stageRect.current
      if (!W || !H) return
      const nx = Math.min(1, Math.max(0, x / W))
      const ny = Math.min(1, Math.max(0, y / H))
      setDecorations((list) =>
        list.map((d, i) => (i === drag.idx ? { ...d, x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 } : d))
      )
      return
    }
    const textDrag = textDragRef.current
    if (textDrag) {
      if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
      const { x, y } = getPoint(e)
      const { width: W, height: H } = stageRect.current
      if (!W || !H) return
      const m = currentTextMetrics()
      if (!m) return
      // 收边：文字块留在画布内（名字过长画不下时退化为仅限制中点范围）
      const minX = Math.min(0.5, (m.w / 2 + 6) / W)
      const maxX = Math.max(0.5, 1 - (m.w / 2 + 6) / W)
      const minY = Math.min(0.5, (m.nameFont / 2 + 4) / H)
      const belowName = profile?.title ? m.nameFont * 1.05 + m.titleFont / 2 + 4 : m.nameFont / 2 + 4
      const maxY = Math.max(0.5, 1 - belowName / H)
      const nx = Math.min(maxX, Math.max(minX, (x + textDrag.offX) / W))
      const ny = Math.min(maxY, Math.max(minY, (y + textDrag.offY) / H))
      setTextPos({ x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 })
      return
    }
    const personDrag = personDragRef.current
    if (!personDrag) return
    if (IS_H5 && e.type?.startsWith('mouse') && e.buttons === 0) return
    const { x, y } = getPoint(e)
    const { width: W, height: H } = stageRect.current
    if (!W || !H) return
    // 收边：小人整体留在画布内（边长 = 舞台高×0.5）
    const half = (H * 0.5) / 2 + 4
    const minX = Math.min(0.5, half / W)
    const maxX = Math.max(0.5, 1 - half / W)
    const minY = Math.min(0.5, half / H)
    const maxY = Math.max(0.5, 1 - half / H)
    const nx = Math.min(maxX, Math.max(minX, (x + personDrag.offX) / W))
    const ny = Math.min(maxY, Math.max(minY, (y + personDrag.offY) / H))
    setPersonPos({ x: Math.round(nx * 1000) / 1000, y: Math.round(ny * 1000) / 1000 })
  }

  const onStageTouchEnd = () => {
    dragRef.current = null
    textDragRef.current = null
    personDragRef.current = null
  }

  /** 反向入口（ADR-011）：去透卡工坊（tab 页，用 switchTab）把动态同款背景做成实体卡 */
  const goWorkshop = () => {
    Taro.switchTab({ url: '/pages/workshop/index' })
  }

  // 名字头衔选框（选中态虚线框；拖动中实时跟随，口径与 TemplateStage 绘制一致）
  const textBox = useMemo(() => {
    if (!stageSize.w || !stageSize.h) return null
    return textBlockMetrics({
      W: stageSize.w,
      H: stageSize.h,
      name: profile?.display_name || '',
      title: profile?.title,
      tpl: getTemplate(templateId),
      custom: textPos,
    })
  }, [stageSize, profile, templateId, textPos])

  // 像素小人选框（同上）
  const personBox = useMemo(() => {
    if (!stageSize.w || !stageSize.h) return null
    return personMetrics(stageSize.w, stageSize.h, getTemplate(templateId), personPos)
  }, [stageSize, templateId, personPos])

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
    // 名字头衔/像素小人自定义与装饰同策略：两种模式都保留（视频模式不渲染但切回不丢）
    if (textPos) config.text_pos = textPos
    if (personPos) config.person_pos = personPos
    if (!showPerson) config.show_person = false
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
              customTextPos={textPos}
              customPersonPos={personPos}
              showPerson={showPerson}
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
              {/* 名字头衔选中框（提示可拖动；触摸命中靠舞台坐标检测，与装饰一致） */}
              {textSelected && textBox && (
                <View
                  className='dynamic-edit__text-box'
                  style={{
                    left: `${Math.max(0, textBox.bx - textBox.w / 2 - 8)}px`,
                    top: `${Math.max(0, textBox.by - textBox.h / 2 - 8)}px`,
                    width: `${textBox.w + 16}px`,
                    height: `${textBox.h + 16}px`,
                  }}
                />
              )}
              {/* 像素小人选中框 */}
              {personSelected && showPerson && personBox && (
                <View
                  className='dynamic-edit__text-box'
                  style={{
                    left: `${Math.max(0, personBox.cx - personBox.S / 2 - 8)}px`,
                    top: `${Math.max(0, personBox.cy - personBox.S / 2 - 8)}px`,
                    width: `${personBox.S + 16}px`,
                    height: `${personBox.S + 16}px`,
                  }}
                />
              )}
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
                背景由算法根据你的名字生成，独一无二；叠加你的特征卡通小人与名字头衔，画布上可直接拖动小人与名字头衔换位。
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
              {/* 像素小人显隐开关（隐藏时画布不渲染、不可拖动） */}
              <View className='dynamic-edit__person-bar'>
                <Text className='dynamic-edit__person-bar-label'>
                  像素小人{showPerson ? '（画布上可拖动摆位）' : '（已隐藏）'}
                </Text>
                <Button
                  className='btn btn--ghost dynamic-edit__bar-btn'
                  onClick={() => {
                    setShowPerson(!showPerson)
                    setPersonSelected(false)
                  }}
                >
                  {showPerson ? '隐藏' : '显示'}
                </Button>
              </View>
              {/* 名字头衔位置已自定义 → 一键恢复当前模板默认版式 */}
              {textPos && (
                <View
                  className='dynamic-edit__text-reset'
                  onClick={() => {
                    setTextPos(null)
                    setTextSelected(false)
                  }}
                >
                  <Text className='dynamic-edit__text-reset-text'>名字头衔位置已自定义 · 恢复模板默认 →</Text>
                </View>
              )}
              {/* 像素小人位置已自定义 → 一键恢复当前模板默认摆位 */}
              {personPos && (
                <View
                  className='dynamic-edit__text-reset'
                  onClick={() => {
                    setPersonPos(null)
                    setPersonSelected(false)
                  }}
                >
                  <Text className='dynamic-edit__text-reset-text'>像素小人位置已自定义 · 恢复默认摆位 →</Text>
                </View>
              )}
              {/* 反向入口（ADR-011）：动态同款静态模板已进透卡工坊，喜欢这款背景可做成实体卡 */}
              <View className='dynamic-edit__to-workshop' onClick={goWorkshop}>
                <Text className='dynamic-edit__to-workshop-text'>
                  喜欢这款背景？去透卡工坊把它印成实体透卡 →
                </Text>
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

/** 近似文字宽度（命中检测用）：CJK≈1em、其他≈0.55em */
function approxTextWidth(s: string, font: number): number {
  let w = 0
  for (const ch of s || '') w += ch.charCodeAt(0) > 0x2e7f ? font : font * 0.55
  return w
}

/**
 * 名字头衔文字块几何（编辑页命中检测/拖拽/选框用，口径与 TemplateStage.drawFrame 一致）：
 * - (ax, ay) = 名字行中心锚点（渲染锚点，拖拽跟随手指的基准）；
 * - (bx, by) + w/h = 整块（名字+头衔）外接框中心与尺寸（命中检测/虚线选框）。
 * 默认版式按对齐方式换算成中心锚点，保证从默认位置拖起的瞬间不跳动。
 */
function textBlockMetrics(opts: {
  W: number
  H: number
  name: string
  title?: string
  tpl: DynamicTemplate
  custom?: DynamicTextPos | null
}): { ax: number; ay: number; bx: number; by: number; w: number; h: number; nameFont: number; titleFont: number } {
  const { W, H, name, title, tpl, custom } = opts
  // 字号公式与 TemplateStage.drawFrame 保持一致
  const nameFont = Math.min(26, Math.max(12, Math.round(H * 0.115)))
  const titleFont = Math.min(13, Math.max(9, Math.round(H * 0.06)))
  const nameW = approxTextWidth(name, nameFont)
  const titleW = title ? approxTextWidth(title, titleFont) : 0
  const w = Math.max(nameW, titleW)
  let ax: number
  let ay: number
  let bx: number
  if (custom) {
    ax = custom.x * W
    ay = custom.y * H
    bx = ax
  } else if (tpl.textPos === 'right') {
    ax = W * 0.94 - nameW / 2
    ay = H * 0.47
    bx = W * 0.94 - w / 2
  } else if (tpl.textPos === 'bottom') {
    ax = W * 0.5
    ay = H * 0.82
    bx = W * 0.5
  } else {
    ax = W * 0.06 + nameW / 2
    ay = H * 0.47
    bx = W * 0.06 + w / 2
  }
  const top = ay - nameFont / 2
  const bottom = title ? ay + nameFont * 1.05 + titleFont / 2 : ay + nameFont / 2
  return { ax, ay, bx, by: (top + bottom) / 2, w, h: bottom - top, nameFont, titleFont }
}

/**
 * 像素小人几何（编辑页命中检测/拖拽/选框用，口径与 TemplateStage.drawFrame 一致）：
 * 锚点 (cx, cy) = 小人中心，边长 S = 舞台高 × 0.5；
 * 缺省摆位按模板 personPos（left/right=1/4 处，center=居中且上移避开底部文字）。
 */
function personMetrics(
  W: number,
  H: number,
  tpl: DynamicTemplate,
  custom?: DynamicTextPos | null,
): { cx: number; cy: number; S: number } {
  const S = H * 0.5
  const cx = custom
    ? custom.x * W
    : tpl.personPos === 'left'
      ? W * 0.25
      : tpl.personPos === 'right'
        ? W * 0.75
        : W * 0.5
  const cy = custom ? custom.y * H : tpl.personPos === 'center' ? H * 0.48 : H * 0.58
  return { cx, cy, S }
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
