// 弱网/省流判断:系统 saveData 或 2g 网络自动进入省流;用户可手动覆盖(存 localStorage)

export type DataSaverPref = 'on' | 'off' | null

const KEY = 'tou:data-saver'

interface NetworkInformationLike {
  saveData?: boolean
}

function conn(): NetworkInformationLike | undefined {
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection
}

/**
 * 自动检测:仅系统级 saveData(用户明确开了省流)视为省流。
 * 不再使用 effectiveType 启发式——系统代理/VPN(TUN 隧道)拉高 RTT 时,
 * Chrome 会把 effectiveType 误判为 2g,导致默认用户误入省流静态帧。
 */
export function autoDataSaver(): boolean {
  return conn()?.saveData === true
}

export function getDataSaverPref(): DataSaverPref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'on' || v === 'off' ? v : null
  } catch {
    return null
  }
}

/** 实际生效值:手动开关优先,未设置时跟随自动检测 */
export function resolveDataSaver(): boolean {
  const p = getDataSaverPref()
  return p === null ? autoDataSaver() : p === 'on'
}

export function setDataSaverPref(v: DataSaverPref): void {
  try {
    if (v === null) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, v)
  } catch {
    // localStorage 不可用时静默跳过
  }
}
