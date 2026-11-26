import { useState } from 'react'

// 视频动态区(动态展示区 video 模式)
// 默认 autoplay muted loop playsinline;
// 省流模式或加载失败 → 显示 poster(无 poster 用主题色占位)+ 播放按钮,点击后才加载/重试
interface VideoStageProps {
  videoUrl: string
  posterUrl?: string | null
  dataSaver: boolean
  onFirstPlay?: () => void // 首次真正播放时回调(埋点 video_play)
}

export default function VideoStage({ videoUrl, posterUrl, dataSaver, onFirstPlay }: VideoStageProps) {
  const [started, setStarted] = useState(false) // 用户在拦截态下主动点击
  const [failed, setFailed] = useState(false)
  const [played, setPlayed] = useState(false)
  const blocked = (dataSaver || failed) && !started

  if (blocked) {
    return (
      <button
        className="stage-video-blocked"
        onClick={() => {
          setFailed(false)
          setStarted(true)
        }}
      >
        {posterUrl ? (
          <img className="stage-video-poster" src={posterUrl} alt="" />
        ) : (
          <div className="stage-video-ph" />
        )}
        <span className="stage-play">▶</span>
        {failed && <span className="stage-video-tip">视频加载失败,点击重试</span>}
      </button>
    )
  }

  return (
    <video
      className="stage-video"
      src={videoUrl}
      poster={posterUrl ?? undefined}
      autoPlay
      muted
      loop
      playsInline
      onError={() => {
        setFailed(true)
        setStarted(false)
      }}
      onPlay={() => {
        if (!played) {
          setPlayed(true)
          onFirstPlay?.()
        }
      }}
    />
  )
}
