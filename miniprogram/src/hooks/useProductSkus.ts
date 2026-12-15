// 动态商品 SKU Hook：优先接口下发，失败回退本地常量；自动去重并发请求
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getPublicConfig } from '@/api/order'
import { getSkus } from '@/api/product'
import type { ProductSku, ProductSkuCategory } from '@/api/types'
import { localProductSkus } from '@/config/skus'

export function useProductSkus(category: ProductSkuCategory = 'physical_card') {
  const [allSkus, setAllSkus] = useState<ProductSku[]>(() =>
    category === 'physical_card' ? localProductSkus() : [],
  )
  const [fromRemote, setFromRemote] = useState(false)
  const [fallbackUnitPrice, setFallbackUnitPrice] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const inflightRef = useRef<Promise<void> | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const reload = useCallback((): Promise<void> => {
    if (inflightRef.current) return inflightRef.current
    setLoading(true)
    const task = (async () => {
      try {
        const remote = await getSkus(category)
        if (!Array.isArray(remote) || remote.length === 0) {
          throw new Error('empty sku list')
        }
        const sorted = [...remote].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
        if (!mountedRef.current) return
        setAllSkus(sorted)
        setFromRemote(true)
      } catch {
        const cfg = await getPublicConfig().catch(() => null)
        if (!mountedRef.current) return
        setFallbackUnitPrice(cfg?.cardUnitPrice)
        setAllSkus(category === 'physical_card' ? localProductSkus(cfg?.cardUnitPrice ?? '0') : [])
        setFromRemote(false)
      } finally {
        inflightRef.current = null
        if (mountedRef.current) setLoading(false)
      }
    })()
    inflightRef.current = task
    return task
  }, [category])

  useEffect(() => {
    reload()
  }, [reload])

  const skus = useMemo(() => allSkus.filter((s) => s.status === 'ENABLED'), [allSkus])

  const isEnabled = useCallback(
    (skuId: string): boolean => !!skuId && skus.some((s) => s.sku_id === skuId),
    [skus],
  )

  /** 仅在成功拉到远端列表后判定下架，避免接口异常走本地兜底时误报下架 */
  const isDelisted = useCallback(
    (skuId: string): boolean => fromRemote && !!skuId && !skus.some((s) => s.sku_id === skuId),
    [fromRemote, skus],
  )

  return {
    skus,
    allSkus,
    fromRemote,
    fallbackUnitPrice,
    loading,
    reload,
    isEnabled,
    isDelisted,
  }
}
