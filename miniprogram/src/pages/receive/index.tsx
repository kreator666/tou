import { View, Text, Button } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getReceivedCards, saveReceivedCard } from '@/api/holder'
import { getPublicCard } from '@/api/public'
import { getToken } from '@/api/request'
import { LayoutItem, PublicCardData, ReceivedCard } from '@/api/types'
import { IS_H5 } from '@/utils/canvas'
import PtIcon from '@/components/PtIcon'
import ThemeRoot from '@/components/ThemeRoot'
import V7CardFace from '@/components/V7CardFace'
import { useTheme } from '@/themes'
import {
  CARD_FIELD_LABELS,
  CARD_FIELD_ORDER,
  ensureLayoutItems,
} from '@/utils/cardLayout'
import { extractShareToken } from '@/utils/shareToken'
import { buildVCard, extractContactFields, safeVCardFileName } from '@/utils/vcard'
import { CAN_WECHAT_LOGIN, wechatLogin } from '@/utils/wechatAuth'
import './index.scss'

const STATUS_TEXT: Record<string, { title: string; desc: string }> = {
  INACTIVE: { title: '名片尚未激活', desc: '该实体碰头卡还未激活，请联系名片主人确认。' },
  LOST: { title: '名片已挂失', desc: '该碰头卡已被主人挂失，暂时无法查看。' },
  DISABLED: { title: '名片已失效', desc: '该名片已停止公开访问，请向分享者获取新的链接。' },
}

export default function ReceivePage() {
  const router = useRouter()
  const { theme } = useTheme()
  const params = router.params || {}
  const token = useMemo(
    () => extractShareToken(params.token || params.url || ''),
    [params.token, params.url]
  )
  const savedId = params.savedId

  const [cardData, setCardData] = useState<PublicCardData | null>(null)
  const [snapshotFallback, setSnapshotFallback] = useState<PublicCardData | null>(null)
  const [savedCard, setSavedCard] = useState<ReceivedCard | null>(null)
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getToken()))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)

  const activeData = cardData || snapshotFallback
  const contactFields = useMemo(() => extractContactFields(activeData), [activeData])
  const isInactive = Boolean(cardData && cardData.cardStatus !== 'ACTIVE')
  const statusInfo = cardData ? STATUS_TEXT[cardData.cardStatus] : undefined
  const showWechatSave = !savedCard && !loggedIn && CAN_WECHAT_LOGIN

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const hasToken = Boolean(getToken())
    setLoggedIn(hasToken)
    let saved: ReceivedCard | null = null
    try {
      if (hasToken) {
        const list = await getReceivedCards()
        saved = list.find((c) => String(c.id) === String(savedId)) ||
          (token ? list.find((c) => c.source_token === token) || null : null)
      }
      setSavedCard(saved)
    } catch {
      // 未登录或列表拉取失败不影响匿名看卡
    }

    if (!token) {
      if (saved?.snapshot) {
        setSnapshotFallback(saved.snapshot as PublicCardData)
      } else {
        setError('无法识别这条名片分享链接，请核对后重试')
      }
      setLoading(false)
      return
    }

    try {
      const data = await getPublicCard(token, true)
      setCardData(data)
      setSnapshotFallback(null)
    } catch {
      if (saved?.snapshot) {
        setSnapshotFallback(saved.snapshot as PublicCardData)
      } else {
        setError('名片不存在或链接已失效，请向分享者获取新的链接')
      }
    } finally {
      setLoading(false)
    }
  }, [token, savedId])

  useEffect(() => {
    load()
  }, [load])

  const items = useMemo<LayoutItem[]>(() => {
    if (!activeData) return []
    const allowed = activeData.shareFields
    const orientation = activeData.orientation || 'portrait'
    return ensureLayoutItems(activeData.layoutPreset, activeData.layoutItems, orientation).map((item) => ({
      ...item,
      hidden: item.hidden || Boolean(allowed && item.field && !allowed.includes(item.field)),
    }))
  }, [activeData])

  const doSave = async () => {
    if (!token) return
    const res = await saveReceivedCard({ token })
    setSavedCard(res)
    Taro.showToast({ title: '已保存到名片夹', icon: 'success' })
  }

  // 未登录时一键完成 Taro.login → /auth/wechat → POST /holder/received，无需跳转登录页
  const handleWechatLoginAndSave = async () => {
    const ok = await wechatLogin()
    if (!ok) return
    setLoggedIn(true)
    await doSave()
  }

  const handleSave = async () => {
    if (!token || saving) return
    if (!getToken()) {
      if (CAN_WECHAT_LOGIN) {
        setSaving(true)
        try {
          await handleWechatLoginAndSave()
        } catch {
          // 请求层已提示
        } finally {
          setSaving(false)
        }
        return
      }
      const modal = await Taro.showModal({
        title: '登录后继续',
        content: '登录碰头账号即可一键保存到名片夹。',
        confirmText: '去登录',
        cancelText: '暂不',
      })
      if (modal.confirm) {
        Taro.navigateTo({
          url: `/pages/login/index?redirect=${encodeURIComponent(`/pages/receive/index?token=${token}`)}`,
        })
      }
      return
    }
    setSaving(true)
    try {
      await doSave()
    } catch {
      // 请求层已提示
    } finally {
      setSaving(false)
    }
  }

  const handleExport = async () => {
    if (!activeData || exporting) return
    setExporting(true)
    const vcard = buildVCard(contactFields)
    const fileName = safeVCardFileName(contactFields.name)
    try {
      const choice = await Taro.showActionSheet({
        itemList: ['复制联系人信息到剪贴板', `下载联系人 ${fileName}`],
      }).catch(() => null)
      if (!choice) return

      if (choice.tapIndex === 0) {
        await Taro.setClipboardData({ data: vcard })
        return
      }

      if (IS_H5) {
        const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 30000)
        Taro.showToast({ title: '已请求下载 vCard', icon: 'none' })
        return
      }

      const filePath = `${Taro.env.USER_DATA_PATH}/${fileName}`
      await new Promise<void>((resolve, reject) => {
        Taro.getFileSystemManager().writeFile({
          filePath,
          data: vcard,
          encoding: 'utf8',
          success: () => resolve(),
          fail: (err) => reject(err),
        })
      })
      await new Promise<void>((resolve, reject) => {
        Taro.openDocument({
          filePath,
          showMenu: true,
          success: () => resolve(),
          fail: (err) => reject(err),
        })
      }).catch(async () => {
        await Taro.setClipboardData({ data: vcard })
        Taro.showToast({ title: '当前环境不支持直接打开，已复制 vCard 文本', icon: 'none' })
      })
    } catch {
      await Taro.setClipboardData({ data: vcard })
      Taro.showToast({ title: '已复制联系人信息', icon: 'success' })
    } finally {
      setExporting(false)
    }
  }

  return (
    <ThemeRoot>
      <View className='receive-page'>
        <View className='receive-page__header'>
          <Text className='receive-page__title'>收到的名片</Text>
          <Text className='receive-page__subtitle'>来自好友的碰头分享</Text>
        </View>

        {loading && (
          <View className='receive-state pt-glass'>
            <Text className='receive-state__text'>正在读取名片…</Text>
          </View>
        )}

        {!loading && error && (
          <View className='receive-state pt-glass'>
            <PtIcon name='error' size={64} color='#C9823B' />
            <Text className='receive-state__title'>无法打开名片</Text>
            <Text className='receive-state__text'>{error}</Text>
          </View>
        )}

        {!loading && isInactive && (
          <View className='receive-state pt-glass'>
            <PtIcon name='error' size={64} color='#C9823B' />
            <Text className='receive-state__title'>{statusInfo?.title || '名片已失效'}</Text>
            <Text className='receive-state__text'>
              {statusInfo?.desc || '该名片已停止公开访问，请向分享者获取新的链接。'}
            </Text>
          </View>
        )}

        {!loading && activeData && !isInactive && (
          <>
            {snapshotFallback && (
              <View className='receive-page__notice'>对方名片暂时无法访问，当前展示保存时的快照</View>
            )}
            <View className='receive-page__stage'>
              <V7CardFace
                items={items}
                fields={contactFields}
                mode={activeData.layoutMode || 'free'}
                orientation={activeData.orientation || 'portrait'}
                themeKey={activeData.themeKey || 'flow'}
                surfaceConfig={activeData.surfaceConfig}
                avatarUrl={contactFields.avatar}
                avatarConfig={activeData.avatarConfig}
                showPrefixes={activeData.showPrefixes}
              />
            </View>

            <View className='receive-fields pt-glass'>
              {CARD_FIELD_ORDER.concat(['website']).map((key) => {
                const value = contactFields[key]
                if (!value) return null
                return (
                  <View key={key} className='receive-fields__row'>
                    <Text className='receive-fields__label'>{CARD_FIELD_LABELS[key]}</Text>
                    <Text className='receive-fields__value' selectable>
                      {value}
                    </Text>
                  </View>
                )
              })}
            </View>

            <View className='receive-page__actions'>
              {showWechatSave && (
                <Text className='receive-page__save-tip'>微信一键登录，即可保存到名片夹</Text>
              )}
              <Button
                className={`pt-btn-primary ${showWechatSave ? 'receive-page__wechat-save' : ''}`}
                loading={saving}
                disabled={saving}
                onClick={() =>
                  savedCard
                    ? Taro.switchTab({ url: '/pages/holder/index' })
                    : handleSave()
                }
              >
                <PtIcon name='contact-save' size={34} color='#FFFFFF' />
                <Text>
                  {savedCard
                    ? '已保存 · 前往名片夹'
                    : showWechatSave
                      ? '微信一键登录并保存'
                      : '保存到名片夹'}
                </Text>
              </Button>
              <Button
                className='receive-page__secondary'
                loading={exporting}
                onClick={handleExport}
              >
                <PtIcon name='workshop-upload' size={34} color={theme.vars['--cta']} />
                <Text>下载/复制联系人信息</Text>
              </Button>
              <Button
                className='receive-page__create'
                onClick={() => Taro.switchTab({ url: '/pages/profile/index' })}
              >
                我也要创建名片
              </Button>
            </View>
          </>
        )}
      </View>
    </ThemeRoot>
  )
}
