import { CoverImage, CoverView, Image, Text, View } from '@tarojs/components'
import { IS_H5 } from '@/utils/canvas'

// 小程序 <canvas type="2d"> 同层渲染失败时原生层高于一切普通 View，
// 覆盖在 Canvas 上的文字/图片必须使用 cover-view / cover-image；H5 保持普通 DOM。
export const OverlayView = IS_H5 ? View : CoverView
export const OverlayText = IS_H5 ? Text : CoverView
export const OverlayImage = IS_H5 ? Image : CoverImage
