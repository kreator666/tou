// 名片 tab：我的名片预览 + 编辑/分享入口
import { View, Text, Button, Image, Video } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyProfile } from '@/api/profile'
import { Profile } from '@/api/types'
import PixelAvatar from '@/components/PixelAvatar'
import TemplateStage from '@/components/TemplateStage'
import DecorationLayer from '@/components/DecorationLayer'
import ThemeRoot from '@/components/ThemeRoot'
import { getTemplate, templateAccent } from '@/dynamic/templates'
import { resolveMediaUrl } from '@/config'
import { useTheme } from '@/themes'
import { requireAuth } from '@/utils/auth'
import { CONTACT_TYPE_TEXT, CONTACT_VISIBILITY_TEXT } from '@/utils/format'
import './index.scss'

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loaded, setLoaded] = useState(false)
  /** 头像照片加载失败（404/跨域）时回退为随机像素小人 */
  const [avatarBroken, setAvatarBroken] = useState(false)
  /** 视频加载失败时降级 poster/随机小人 */
  const [videoBroken, setVideoBroken] = useState(false)
  const { theme } = useTheme()

  useDidShow(async () => {
    if (!requireAuth()) return
    try {
      setAvatarBroken(false)
      setVideoBroken(false)
      setProfile(await getMyProfile())
    } finally {
      setLoaded(true)
    }
  })

  const goEdit = () => Taro.navigateTo({ url: '/pages/profile-edit/index' })
  const goShare = () => Taro.navigateTo({ url: '/pages/profile-share/index' })
  const goDynamicEdit = () => Taro.navigateTo({ url: '/pages/dynamic-edit/index' })

  const cfg = profile?.dynamic_config
  // ADR-010：动态区 = 动态模板（生成艺术）或视频；mode='canvas'/null 历史数据按默认模板 flow-ink 渲染
  const isVideo = cfg?.mode === 'video' && !!cfg?.video_url
  const tpl = getTemplate(cfg?.mode === 'template' ? cfg?.template_id : 'flow-ink')
  const decorations = cfg?.decorations || []
  /** 装饰颜色：模板模式用模板色板强调色，视频用主题主色（SVG data-uri 为独立文档，须传实际色值） */
  const decorColor = !isVideo ? templateAccent(tpl) : theme.vars['--color-primary']

  return (
    <ThemeRoot>
      <View className='profile-page'>
        {loaded && !profile && (
          <View className='card profile-page__empty'>
            <Text className='text-title'>还没有名片</Text>
            <Text className='text-secondary profile-page__empty-tip'>
              创建你的电子名片，分享链接或绑定 NFC 透卡
            </Text>
            <Button className='btn btn--primary' onClick={goEdit}>
              创建名片
            </Button>
          </View>
        )}

        {profile && (
          <>
            {/* 名片预览卡 */}
            <View className='card profile-card'>
              <View className='profile-card__header'>
                {/* 头部小头像：正常显示照片（圆角裁切）；无头像或加载失败时为静态随机像素小人 */}
                <View className='profile-card__avatar'>
                  {profile.avatar && !avatarBroken ? (
                    <Image
                      className='profile-card__avatar-img'
                      src={resolveMediaUrl(profile.avatar)}
                      mode='aspectFill'
                      onError={() => setAvatarBroken(true)}
                    />
                  ) : (
                    <PixelAvatar name={profile.display_name} size={72} animated={false} />
                  )}
                </View>
                <View className='profile-card__meta'>
                  <Text className='profile-card__name'>{profile.display_name}</Text>
                  <Text className='profile-card__title'>
                    {profile.title} · {profile.company}
                  </Text>
                </View>
              </View>
              <Text className='profile-card__bio'>{profile.bio}</Text>

              {/* 动态展示区（ADR-010：动态模板=生成艺术+特征小人+名字头衔 / 视频 + 装饰叠加） */}
              <View className='profile-card__anim'>
                {isVideo && !videoBroken ? (
                  <Video
                    className='profile-card__anim-video'
                    src={resolveMediaUrl(cfg!.video_url!)}
                    poster={cfg?.poster_url ? resolveMediaUrl(cfg.poster_url) : undefined}
                    muted
                    autoplay
                    loop
                    controls={false}
                    objectFit='cover'
                    onError={() => setVideoBroken(true)}
                  />
                ) : cfg?.mode === 'video' && cfg?.poster_url && !videoBroken ? (
                  // 视频失败降级封面
                  <Image
                    className='profile-card__anim-video'
                    src={resolveMediaUrl(cfg.poster_url)}
                    mode='aspectFill'
                    onError={() => setVideoBroken(true)}
                  />
                ) : (
                  <TemplateStage
                    templateId={tpl.id}
                    avatar={profile.avatar}
                    name={profile.display_name}
                    title={profile.title}
                    customTextPos={cfg?.mode === 'template' ? cfg?.text_pos : undefined}
                    customPersonPos={cfg?.mode === 'template' ? cfg?.person_pos : undefined}
                    showPerson={cfg?.mode === 'template' ? cfg?.show_person !== false : true}
                  />
                )}
                {/* 装饰叠加层（所有 mode 共用） */}
                <DecorationLayer decorations={decorations} color={decorColor} />
                {/* 编辑入口 */}
                <View className='profile-card__anim-edit' onClick={goDynamicEdit}>
                  <Text className='profile-card__anim-edit-text'>编辑</Text>
                </View>
              </View>
              <Text className='profile-card__anim-tip'>
                {isVideo ? '视频名片' : `模板 · ${tpl.name}（背景由算法生成，独一无二）`}
              </Text>

              <View className='profile-card__contacts'>
                {(profile.contacts || []).map((c) => (
                  <ContactRow
                    key={c.type}
                    label={CONTACT_TYPE_TEXT[c.type] || c.type}
                    value={c.value}
                    level={c.visibility}
                  />
                ))}
                {(profile.contacts || []).length === 0 && (
                  <ContactRow label='联系方式' value='' />
                )}
              </View>
            </View>

            {/* 操作按钮：flex 行内等宽两按钮，同高同 padding 同字号 */}
            <View className='profile-page__actions'>
              <Button className='btn btn--primary profile-page__action-btn' onClick={goEdit}>
                编辑资料
              </Button>
              <Button className='btn btn--accent profile-page__action-btn' onClick={goShare}>
                分享名片
              </Button>
            </View>
          </>
        )}
      </View>
    </ThemeRoot>
  )
}

/** 联系方式行：带可见性徽标 */
function ContactRow({
  label,
  value,
  level,
}: {
  label: string
  value: string
  level?: string
}) {
  const levelText = (CONTACT_VISIBILITY_TEXT as Record<string, string>)[level || ''] || ''
  return (
    <View className='row--between profile-card__contact'>
      <Text className='text-secondary'>{label}</Text>
      <View className='row'>
        <Text>{value || '未填写'}</Text>
        {levelText && <Text className='profile-card__vis'>{levelText}</Text>}
      </View>
    </View>
  )
}
