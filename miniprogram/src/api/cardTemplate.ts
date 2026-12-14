import { request } from './request'
import type { CardTemplate } from './types'

export function getCardTemplates(): Promise<CardTemplate[]> {
  return request({ url: '/card-templates' })
}

export function saveCardTemplate(data: Omit<CardTemplate, 'id' | 'created_at'> & { id?: string }): Promise<CardTemplate> {
  return request({ url: '/card-templates', method: 'POST', data })
}

export function deleteCardTemplate(id: string): Promise<void> {
  return request({ url: `/card-templates/${id}`, method: 'DELETE' })
}
