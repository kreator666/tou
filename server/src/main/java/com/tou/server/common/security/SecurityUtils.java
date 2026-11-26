package com.tou.server.common.security;

import com.tou.server.common.BizException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * 当前登录用户工具
 */
public final class SecurityUtils {

    private SecurityUtils() {
    }

    /** 当前登录用户，未登录抛 401 业务异常 */
    public static JwtAuthFilter.LoginUser current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof JwtAuthFilter.LoginUser u) {
            return u;
        }
        throw new BizException(401, "未登录或登录已失效");
    }

    /** 当前登录用户 ID */
    public static Long currentUserId() {
        return current().userId();
    }

    /** 当前操作人展示名（审计用），未登录返回 anonymous */
    public static String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof JwtAuthFilter.LoginUser u) {
            return u.name() != null ? u.name() : String.valueOf(u.userId());
        }
        return "anonymous";
    }
}
