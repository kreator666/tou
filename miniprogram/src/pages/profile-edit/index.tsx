import { View, Text, Input, Textarea, Button, Image } from '@tarojs/components'
import Taro, { useDidShow, useRouter } from '@tarojs/taro'
import { useState } from 'react'
import { getIdentityAssets, updateIdentityAssets } from '@/api/user'
import { uploadImage } from '@/api/media'
import { IdentityAssets } from '@/api/types'
import ThemeRoot from '@/components/ThemeRoot'
import { resolveMediaUrl } from '@/config'
import { requireAuth } from '@/utils/auth'
import { CARD_FIELD_LABELS } from '@/utils/cardLayout'
import { identifyAssets, RecognizedIdentity } from '@/utils/identity'
import './index.scss'

const EMPTY_ASSETS: IdentityAssets = {
  name: '',
  role: '',
  org: '',
  bio: '',
  phone: '',
  wechat: '',
  email: '',
  douyin: '',
  red: '',
  website: '',
  avatar: '',
  brand_logo: '',
}

const FORM_FIELDS: { key: keyof IdentityAssets; placeholder: string; textarea?: boolean }[] = [
  { key: 'name', placeholder: '你的真实姓名或常用名（必填）' },
  { key: 'role', placeholder: '如：产品设计师 / 独立开发者' },
  { key: 'org', placeholder: '所在公司、团队或工作室' },
  { key: 'bio', placeholder: '用一两句话介绍你的方向与专长', textarea: true },
  { key: 'phone', placeholder: '联系电话' },
  { key: 'wechat', placeholder: '微信号' },
  { key: 'email', placeholder: 'name@example.com' },
  { key: 'douyin', placeholder: '抖音号（选填）' },
  { key: 'red', placeholder: '小红书号（选填）' },
  { key: 'website', placeholder: 'https://your-site.com（选填）' },
]

export default function ProfileEditPage() {
  const router = useRouter()
  const createAfterSave = router.params?.create === '1'
  const [form, setForm] = useState<IdentityAssets>(EMPTY_ASSETS)
  const [pasteText, setPasteText] = useState('')
  const [recognitionMsg, setRecognitionMsg] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    try {
      const assets = await getIdentityAssets()
      setForm({ ...EMPTY_ASSETS, ...assets })
    } catch {
      // 请求层已提示
    }
  })

  const setField = (key: keyof IdentityAssets, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const applyRecognized = (values: RecognizedIdentity) => {
    setForm((prev) => ({ ...prev, ...values }))
    setRecognitionMsg(`已填入 ${Object.keys(values).length} 项候选资料，可继续修改后保存。`)
  }

  const handleIdentify = async () => {
    const values = identifyAssets(pasteText)
    const keys = Object.keys(values) as (keyof IdentityAssets)[]
    if (!keys.length) {
      setRecognitionMsg('未识别到字段，原文已保留，可在下方手动填写。')
      return
    }
    const conflicts = keys.filter(
      (key) => !!form[key]?.trim() && form[key].trim() !== values[key]
    )
    if (conflicts.length > 0) {
      const labels = conflicts.map((key) => CARD_FIELD_LABELS[key] || key).join('、')
      const res = await Taro.showModal({
        title: '覆盖已有信息？',
        content: `识别结果与当前表单的「${labels}」不同，是否用识别结果覆盖？`,
        confirmText: '覆盖填入',
        cancelText: '保留原值',
      })
      if (!res.confirm) {
        setRecognitionMsg('已取消覆盖，表单保持原有内容。')
        return
      }
    }
    applyRecognized(values)
  }

  const handleChooseAvatar = async () => {
    if (uploading) return
    let filePath = ''
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      filePath = res.tempFilePaths[0]
    } catch {
      return
    }
    setUploading(true)
    Taro.showLoading({ title: '上传头像中…' })
    try {
      const { url } = await uploadImage(filePath, 'avatar')
      setField('avatar', url)
      Taro.showToast({ title: '头像已更新', icon: 'success' })
    } finally {
      Taro.hideLoading()
      setUploading(false)
    }
  }

  const handleSave = async () => {
    const name = form.name.trim()
    if (!name) {
      Taro.showToast({ title: '请填写姓名', icon: 'none' })
      return
    }
    if (form.email && !/^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(form.email.trim())) {
      Taro.showToast({ title: '邮箱格式不正确', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      const payload: IdentityAssets = { ...form, name }
      for (const key of Object.keys(payload) as (keyof IdentityAssets)[]) {
        payload[key] = payload[key]?.trim() || ''
      }
      await updateIdentityAssets(payload)
      Taro.showToast({ title: '信息资产已保存', icon: 'success' })
      setTimeout(() => {
        if (createAfterSave) {
          Taro.redirectTo({ url: '/pages/card-editor/index?new=1' })
        } else {
          Taro.navigateBack({
            fail: () => Taro.switchTab({ url: '/pages/profile/index' }),
          })
        }
      }, 400)
    } catch {
      // 请求层已提示
    } finally {
      setSaving(false)
    }
  }

  return (
    <ThemeRoot>
      <View className='profile-edit'>
        <View className='profile-edit__hero'>
          <Text className='profile-edit__title'>公共身份资产</Text>
          <Text className='profile-edit__subtitle'>一次维护姓名、职位与联系方式，多张名片自动读取</Text>
        </View>

        <View className='card profile-edit__paste-card'>
          <Text className='form-item__label'>智能识别填入</Text>
          <Textarea
            className='profile-edit__paste-input'
            placeholder='粘贴一段自我介绍、简历摘要或联系方式，例如：我叫陆景川，职位：品牌设计师，公司：屿光工作室，微信：lujc_design'
            value={pasteText}
            maxlength={2000}
            onInput={(e) => setPasteText(e.detail.value)}
          />
          <Button className='profile-edit__identify-btn' onClick={handleIdentify}>
            识别并填入
          </Button>
          {!!recognitionMsg && <Text className='profile-edit__recognition'>{recognitionMsg}</Text>}
        </View>

        <View className='card profile-edit__form-card'>
          <View className='profile-edit__avatar-row' onClick={handleChooseAvatar}>
            <View className='profile-edit__avatar-preview'>
              {form.avatar ? (
                <Image
                  className='profile-edit__avatar-img'
                  src={resolveMediaUrl(form.avatar)}
                  mode='aspectFill'
                />
              ) : (
                <Text className='profile-edit__avatar-letter'>{form.name?.slice(0, 1) || '碰'}</Text>
              )}
            </View>
            <View className='profile-edit__avatar-meta'>
              <Text className='profile-edit__avatar-action'>
                {uploading ? '上传中…' : form.avatar ? '点击更换头像' : '点击上传头像'}
              </Text>
              <Text className='profile-edit__avatar-hint'>将同步作为新名片的默认头像</Text>
            </View>
          </View>

          {FORM_FIELDS.map((def) => (
            <View className='form-item' key={def.key}>
              <Text className='form-item__label'>
                {CARD_FIELD_LABELS[def.key]}
                {def.key === 'name' && <Text className='profile-edit__required'> *</Text>}
              </Text>
              {def.textarea ? (
                <Textarea
                  className='form-item__input profile-edit__textarea'
                  placeholder={def.placeholder}
                  value={form[def.key]}
                  maxlength={1000}
                  onInput={(e) => setField(def.key, e.detail.value)}
                />
              ) : (
                <Input
                  className='form-item__input'
                  placeholder={def.placeholder}
                  value={form[def.key]}
                  maxlength={def.key === 'bio' ? 1000 : 128}
                  onInput={(e) => setField(def.key, e.detail.value)}
                />
              )}
            </View>
          ))}

          <Button
            className={`pt-btn-primary ${saving ? 'btn--disabled' : ''}`}
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? '保存中…' : createAfterSave ? '保存并继续创建名片' : '保存到我的信息资产'}
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}
