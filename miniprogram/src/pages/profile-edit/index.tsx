// 编辑资料页：全字段表单 + 每个字段的可见性选择（对应 visibility JSONB）
// 联系方式（手机/邮箱/微信）UI 上分字段输入，提交/回显时与 server 的
// contacts: [{type,value,visibility}] 数组互转（见 server profile 契约）
import { View, Text, Input, Textarea, Button, Picker, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import { getMyProfile, createProfile, updateProfile } from '@/api/profile'
import { uploadImage } from '@/api/media'
import { ContactItem, ContactVisibility, Profile, VisibilityLevel } from '@/api/types'
import PixelAvatar from '@/components/PixelAvatar'
import ThemeRoot from '@/components/ThemeRoot'
import { resolveMediaUrl } from '@/config'
import { requireAuth } from '@/utils/auth'
import './index.scss'

/** 基础字段（visibility 为 public|contacts|private） */
type BaseFieldKey = 'display_name' | 'title' | 'company' | 'bio'
/** 联系方式字段（映射 contacts 数组元素，visibility 为 public|click|private） */
type ContactFieldKey = 'phone' | 'email' | 'wechat'
type FieldKey = BaseFieldKey | ContactFieldKey

const BASE_FIELD_DEFS: { key: BaseFieldKey; label: string; placeholder: string; textarea?: boolean }[] = [
  { key: 'display_name', label: '姓名', placeholder: '你的姓名' },
  { key: 'title', label: '职位', placeholder: '如：产品设计师' },
  { key: 'company', label: '公司', placeholder: '公司名称' },
  { key: 'bio', label: '简介', placeholder: '一句话介绍自己', textarea: true },
]

const CONTACT_FIELD_DEFS: { key: ContactFieldKey; label: string; placeholder: string }[] = [
  { key: 'phone', label: '手机号', placeholder: '联系电话' },
  { key: 'email', label: '邮箱', placeholder: '联系邮箱' },
  { key: 'wechat', label: '微信号', placeholder: '微信号' },
]

const VISIBILITY_OPTIONS: { value: VisibilityLevel; label: string }[] = [
  { value: 'public', label: '公开' },
  { value: 'contacts', label: '仅联系人' },
  { value: 'private', label: '私密' },
]

const CONTACT_VISIBILITY_OPTIONS: { value: ContactVisibility; label: string }[] = [
  { value: 'public', label: '公开' },
  { value: 'click', label: '点击可见' },
  { value: 'private', label: '私密' },
]

export default function ProfileEditPage() {
  const [profileId, setProfileId] = useState<number | ''>('')
  const [form, setForm] = useState<Record<FieldKey, string>>({
    display_name: '',
    title: '',
    company: '',
    bio: '',
    phone: '',
    email: '',
    wechat: '',
  })
  const [visibility, setVisibility] = useState<Record<string, VisibilityLevel>>({})
  const [contactVisibility, setContactVisibility] = useState<Record<string, ContactVisibility>>({})
  const [avatar, setAvatar] = useState('')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)

  useDidShow(async () => {
    if (!requireAuth()) return
    const p = await getMyProfile()
    if (p) {
      setProfileId(p.profile_id)
      setAvatar(p.avatar || '')
      // contacts 数组 -> 分字段表单
      const contactOf = (type: string) => p.contacts?.find((c) => c.type === type)
      setForm({
        display_name: p.display_name || '',
        title: p.title || '',
        company: p.company || '',
        bio: p.bio || '',
        phone: contactOf('phone')?.value || '',
        email: contactOf('email')?.value || '',
        wechat: contactOf('wechat')?.value || '',
      })
      setVisibility(p.visibility || {})
      const cv: Record<string, ContactVisibility> = {}
      for (const c of p.contacts || []) {
        cv[c.type] = c.visibility
      }
      setContactVisibility(cv)
    }
  })

  const setField = (key: FieldKey, value: string) =>
    setForm((f) => ({ ...f, [key]: value }))

  const setFieldVisibility = (key: BaseFieldKey, level: VisibilityLevel) =>
    setVisibility((v) => ({ ...v, [key]: level }))

  const setContactFieldVisibility = (key: ContactFieldKey, level: ContactVisibility) =>
    setContactVisibility((v) => ({ ...v, [key]: level }))

  /** 选择并上传头像：chooseImage（H5 为 file input）→ uploadFile → 写本地 avatar 状态，随表单保存 */
  const handleChooseAvatar = async () => {
    if (uploading) return
    let filePath = ''
    try {
      const res = await Taro.chooseImage({ count: 1, sizeType: ['compressed'] })
      filePath = res.tempFilePaths[0]
    } catch {
      return // 用户取消选择
    }
    setUploading(true)
    Taro.showLoading({ title: '上传中…' })
    try {
      const { url } = await uploadImage(filePath, 'avatar')
      setAvatar(url)
      Taro.showToast({ title: '头像已上传', icon: 'success' })
    } catch {
      // toast 已在 uploadImage 内处理
    } finally {
      Taro.hideLoading()
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (!form.display_name.trim()) {
      Taro.showToast({ title: '姓名不能为空', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      // 分字段 -> contacts 数组（空值不上送）
      const contacts: ContactItem[] = CONTACT_FIELD_DEFS.filter((d) => form[d.key].trim()).map(
        (d) => ({
          type: d.key,
          value: form[d.key].trim(),
          visibility: contactVisibility[d.key] || 'public',
        })
      )
      const payload: Partial<Profile> = {
        display_name: form.display_name.trim(),
        title: form.title,
        company: form.company,
        bio: form.bio,
        avatar,
        contacts,
        visibility,
      }
      if (profileId !== '') {
        await updateProfile(profileId, payload)
      } else {
        await createProfile(payload)
      }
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
      <View className='profile-edit'>
        <View className='card'>
          {/* 头像上传：正常显示照片；未上传时显示随机像素小人 + 提示 */}
          <View className='form-item'>
            <Text className='form-item__label'>头像</Text>
            <View className='profile-edit__avatar-row' onClick={handleChooseAvatar}>
              <View className='profile-edit__avatar-preview'>
                {avatar ? (
                  <Image
                    className='profile-edit__avatar-img'
                    src={resolveMediaUrl(avatar)}
                    mode='aspectFill'
                  />
                ) : (
                  <PixelAvatar name={form.display_name || 'TOU'} size={72} animated={false} />
                )}
              </View>
              <View className='profile-edit__avatar-meta'>
                <Text className='profile-edit__avatar-action'>
                  {uploading ? '上传中…' : avatar ? '点击更换头像' : '点击上传头像'}
                </Text>
                {!avatar && (
                  <Text className='profile-edit__avatar-hint'>
                    未上传头像，已生成随机像素形象
                  </Text>
                )}
              </View>
            </View>
            {/* 名片动态区效果预览：有头像=特征提取卡通小人，无头像=随机像素小人 */}
            <View className='profile-edit__anim-preview'>
              <PixelAvatar avatarUrl={avatar} name={form.display_name || 'TOU'} size={72} />
              <Text className='profile-edit__anim-tip'>名片动态区效果预览</Text>
            </View>
          </View>

          {BASE_FIELD_DEFS.map((def) => {
            const current = visibility[def.key] || 'public'
            const currentLabel =
              VISIBILITY_OPTIONS.find((o) => o.value === current)?.label || '公开'
            return (
              <View className='form-item' key={def.key}>
                <View className='row--between'>
                  <Text className='form-item__label'>{def.label}</Text>
                  {/* 字段级可见性选择 */}
                  <Picker
                    mode='selector'
                    range={VISIBILITY_OPTIONS.map((o) => o.label)}
                    value={VISIBILITY_OPTIONS.findIndex((o) => o.value === current)}
                    onChange={(e) =>
                      setFieldVisibility(
                        def.key,
                        VISIBILITY_OPTIONS[Number(e.detail.value)].value
                      )
                    }
                  >
                    <Text className='profile-edit__vis'>可见性：{currentLabel} ›</Text>
                  </Picker>
                </View>
                {def.textarea ? (
                  <Textarea
                    className='form-item__input profile-edit__textarea'
                    placeholder={def.placeholder}
                    value={form[def.key]}
                    onInput={(e) => setField(def.key, e.detail.value)}
                  />
                ) : (
                  <Input
                    className='form-item__input'
                    placeholder={def.placeholder}
                    value={form[def.key]}
                    onInput={(e) => setField(def.key, e.detail.value)}
                  />
                )}
              </View>
            )
          })}

          {CONTACT_FIELD_DEFS.map((def) => {
            const current = contactVisibility[def.key] || 'public'
            const currentLabel =
              CONTACT_VISIBILITY_OPTIONS.find((o) => o.value === current)?.label || '公开'
            return (
              <View className='form-item' key={def.key}>
                <View className='row--between'>
                  <Text className='form-item__label'>{def.label}</Text>
                  <Picker
                    mode='selector'
                    range={CONTACT_VISIBILITY_OPTIONS.map((o) => o.label)}
                    value={CONTACT_VISIBILITY_OPTIONS.findIndex((o) => o.value === current)}
                    onChange={(e) =>
                      setContactFieldVisibility(
                        def.key,
                        CONTACT_VISIBILITY_OPTIONS[Number(e.detail.value)].value
                      )
                    }
                  >
                    <Text className='profile-edit__vis'>可见性：{currentLabel} ›</Text>
                  </Picker>
                </View>
                <Input
                  className='form-item__input'
                  placeholder={def.placeholder}
                  value={form[def.key]}
                  onInput={(e) => setField(def.key, e.detail.value)}
                />
              </View>
            )
          })}
          <Button
            className={`btn btn--primary ${saving ? 'btn--disabled' : ''}`}
            disabled={saving}
            onClick={handleSave}
          >
            {saving ? '保存中…' : '保存'}
          </Button>
        </View>
      </View>
    </ThemeRoot>
  )
}
