import { useEffect, useRef, useState } from 'react'
import type { DynamicTemplate } from './templates'
import type { TextPosSpec } from '../types'
import { createArt } from './genart/engine'
import PixelPersonAnim from '../anim/PixelPersonAnim'
import type { PersonFeatures } from '../anim/pixelPerson'

// 模板名片舞台(ADR-010):生成式艺术动态背景 + 特征卡通小人 + 名字头衔
// ⚠️ 渲染规则与 miniprogram 端保持一致:
//    背景=genart 算法按 seed=displayName 生成(同人同背景);
//    小人=特征卡通像素小人(无头像随机),尺寸=动态区高×0.5,
//    personPos:left=左 1/4、center=水平居中、right=右 1/4(均垂直居中偏下);
//    名字头衔按 textPos(left/right=对应侧垂直居中,bottom=底部居中),
//    customTextPos(编辑页拖动存 dynamic_config.text_pos)存在时覆盖默认版式,
//    锚点=名字行中心、水平居中;dark 模板名字加轻微 text-shadow。
// 性能策略:30fps 限帧、DPR≤2、IntersectionObserver 滚出视口暂停、dt 限幅;
// 省流模式预跑 40 步积累画面后静态一帧,不开 RAF。

interface TemplateStageProps {
  template: DynamicTemplate
  seed: string // displayName,同一人永远同一背景
  features?: PersonFeatures | null // 头像提取特征;无头像/提取失败传 null 走随机
  name: string
  titleLine?: string
  /** 名字头衔自定义位置(dynamic_config.text_pos):锚点=名字行中心;null/缺省=模板默认版式 */
  customTextPos?: TextPosSpec | null
  /** 像素小人自定义位置(dynamic_config.person_pos):锚点=小人中心;null/缺省=模板默认摆位 */
  customPersonPos?: TextPosSpec | null
  /** 是否显示像素小人(dynamic_config.show_person):false=隐藏,缺省显示 */
  showPerson?: boolean
  dataSaver: boolean
}

export default function TemplateStage({ template, seed, features, name, titleLine, customTextPos, customPersonPos, showPerson, dataSaver }: TemplateStageProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })

  // 容器尺寸跟踪(aspect-ratio 由父级 .stage 保证)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const apply = () => setSize({ w: box.clientWidth, h: box.clientHeight })
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(box)
    return () => ro.disconnect()
  }, [])

  // genart 背景动画(尺寸变化重建实例,trail 类算法需要重置画布)
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || size.w === 0 || size.h === 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2) // DPR≤2
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    const art = createArt(template.art, seed, template.palette, size.w, size.h)
    art.resize(size.w, size.h)

    const drawFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      art.draw(ctx)
    }

    // 省流模式:预跑 40 步积累画面(拖尾/轨道成形)后静态一帧
    if (dataSaver) {
      for (let i = 0; i < 40; i++) art.step(1 / 30)
      drawFrame()
      return
    }

    let raf = 0
    let last = performance.now()
    // 可见性跟踪:滚出视口即暂停绘制与状态更新。
    // ioSeenVisible 守卫:IO 误报 false(容器初始 0 尺寸/视口被挤压)且从未确认
    // 可见过时,不允许暂停——否则动画永久静止且无恢复路径(与用户端同款修复)
    let visible = true
    let ioSeenVisible = false
    const io = new IntersectionObserver((entries) => {
      const v = entries[0]?.isIntersecting ?? true
      if (v) ioSeenVisible = true
      visible = v || !ioSeenVisible
    })
    io.observe(canvas)

    // 切后台 RAF 自动停止;回前台重置时钟避免 dt 跳变(0.25s 限幅双保险)
    const onVisibility = () => {
      last = performance.now()
    }
    document.addEventListener('visibilitychange', onVisibility)

    // 限 30fps(累积器,帧率无关),dt 限幅防切后台后跳变
    let acc = 0
    const FRAME = 1 / 30
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.25)
      last = now
      if (visible) {
        acc += dt
        if (acc >= FRAME) {
          art.step(acc)
          drawFrame()
          acc = 0
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [template, seed, size.w, size.h, dataSaver])

  const personSize = Math.round(size.h * 0.5)
  // 小人摆位:.tpl-person 以 translate(-50%,-50%) 锚定中心;
  // 默认垂直位与小程序端一致(center=48% 避开底部文字,其余=58%),自定义位直接给 left/top 百分比
  const personStyle = customPersonPos
    ? { left: `${customPersonPos.x * 100}%`, top: `${customPersonPos.y * 100}%` }
    : {
        left: template.personPos === 'left' ? '25%' : template.personPos === 'right' ? '75%' : '50%',
        top: template.personPos === 'center' ? '48%' : '58%',
      }

  const textBlock = (
    <>
      <div
        className="tpl-name"
        style={{
          color: template.nameColor,
          textShadow: template.dark ? '0 1px 8px rgba(0,0,0,0.45)' : undefined,
        }}
      >
        {name}
      </div>
      {titleLine && (
        <div
          className="tpl-title"
          style={{
            color: template.titleColor,
            textShadow: template.dark ? '0 1px 6px rgba(0,0,0,0.35)' : undefined,
          }}
        >
          {titleLine}
        </div>
      )}
    </>
  )

  return (
    <div ref={boxRef} className="tpl-stage">
      <canvas ref={canvasRef} className="tpl-art" />
      {showPerson !== false && size.h > 0 && (
        <div className="tpl-person" style={personStyle}>
          <PixelPersonAnim seed={seed} features={features} size={personSize} animate={!dataSaver} />
        </div>
      )}
      {customTextPos ? (
        <div
          className="tpl-text tpl-text-custom"
          style={{ left: `${customTextPos.x * 100}%`, top: `${customTextPos.y * 100}%` }}
        >
          {textBlock}
        </div>
      ) : (
        <div className={`tpl-text tpl-text-${template.textPos}`}>{textBlock}</div>
      )}
    </div>
  )
}
