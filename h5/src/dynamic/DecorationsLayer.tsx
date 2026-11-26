import { DECORATION_BASE_SIZE, getDecorationShape } from './decorations'
import type { DecorationSpec } from './decorations'

// 装饰叠加层:渲染在动态展示区最上层
// 定位:left=x*100%、top=y*100%,基准尺寸 28px×scale,translate(-50%,-50%) 居中锚点
interface DecorationsLayerProps {
  decorations?: DecorationSpec[] | null
  color: string // template 模式取模板 accent,canvas/video 模式取主题主色
}

export default function DecorationsLayer({ decorations, color }: DecorationsLayerProps) {
  if (!decorations || decorations.length === 0) return null
  return (
    <>
      {decorations.map((d, i) => {
        const shape = getDecorationShape(d.id)
        if (!shape) return null
        const size = DECORATION_BASE_SIZE * (d.scale ?? 1)
        return (
          <svg
            key={`${d.id}-${i}`}
            className="deco"
            width={size}
            height={size}
            viewBox="0 0 24 24"
            aria-hidden="true"
            style={{ left: `${d.x * 100}%`, top: `${d.y * 100}%`, color }}
            dangerouslySetInnerHTML={{ __html: shape }}
          />
        )
      })}
    </>
  )
}
