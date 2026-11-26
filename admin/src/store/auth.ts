import { create } from 'zustand'

const TOKEN_KEY = 'tou_admin_token'
const USER_KEY = 'tou_admin_user'

interface AuthState {
  token: string
  username: string
  login: (token: string, username: string) => void
  logout: () => void
}

/** 登录态：JWT 存 localStorage，刷新不丢 */
export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem(TOKEN_KEY) ?? '',
  username: localStorage.getItem(USER_KEY) ?? '',
  login: (token, username) => {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, username)
    set({ token, username })
  },
  logout: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    set({ token: '', username: '' })
  },
}))
