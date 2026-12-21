package com.tou.server.common.config;

import com.tou.server.common.security.JwtAuthFilter;
import org.springframework.http.HttpStatus;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Spring Security 配置：
 * - /api/p/**、/api/auth/**、/api/admin/auth/login、/api/config/public、/api/products/**、/api/pay/virtual/notify、/api/pay/wechat/notify、/c/**、/uploads/** 匿名可访问
 * - /api/admin/** 需要 ADMIN 角色
 * - 其余接口需登录
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtAuthFilter jwtAuthFilter) throws Exception {
        http
                // 无会话 JWT，关闭 CSRF
                .csrf(csrf -> csrf.disable())
                .cors(cors -> {
                })
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // 匿名可访问：访客落地页数据/埋点、认证、公开配置、上架商品、微信回调（虚拟支付发货推送 / 支付 v3 结果回调）、H5 分流、上传资源
                        .requestMatchers("/api/p/**", "/api/auth/**", "/api/admin/auth/login",
                                "/api/config/public", "/api/products/**", "/api/pay/virtual/notify",
                                "/api/pay/wechat/notify",
                                "/c/**", "/uploads/**", "/error").permitAll()
                        // 后台接口需要 ADMIN 角色
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        // 其余需登录
                        .anyRequest().authenticated())
                // 未认证/无权限时返回信封格式
                .exceptionHandling(eh -> eh
                        .authenticationEntryPoint((req, res, ex) -> {
                            res.setStatus(HttpStatus.UNAUTHORIZED.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.setCharacterEncoding("UTF-8");
                            res.getWriter().write("{\"code\":401,\"message\":\"未登录或登录已失效\",\"data\":null}");
                        })
                        .accessDeniedHandler((req, res, ex) -> {
                            res.setStatus(HttpStatus.FORBIDDEN.value());
                            res.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            res.setCharacterEncoding("UTF-8");
                            res.getWriter().write("{\"code\":403,\"message\":\"无权限访问\",\"data\":null}");
                        }))
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** BCrypt 密码哈希（管理员账号） */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
