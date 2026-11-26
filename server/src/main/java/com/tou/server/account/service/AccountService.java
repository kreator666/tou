package com.tou.server.account.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.security.JwtUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 账号服务：短信验证码（dev 固定 123456）+ JWT 登录；微信登录留 TODO 接口位。
 */
@Slf4j
@Service
public class AccountService {

    /** dev 环境固定验证码 */
    public static final String DEV_SMS_CODE = "123456";
    private static final String SMS_KEY_PREFIX = "tou:sms:";

    private final SysUserMapper userMapper;
    private final JwtUtil jwtUtil;
    private final RedisHelper redis;
    /** Redis 故障时的内存兜底验证码（dev 用） */
    private final Map<String, String> memoryCode = new ConcurrentHashMap<>();
    private final boolean devMode;

    public AccountService(SysUserMapper userMapper, JwtUtil jwtUtil, RedisHelper redis,
                          @Value("${spring.profiles.active:dev}") String profile) {
        this.userMapper = userMapper;
        this.jwtUtil = jwtUtil;
        this.redis = redis;
        this.devMode = !"prod".equals(profile);
    }

    /**
     * 发送短信验证码：dev 环境固定 123456 并在响应中返回提示；
     * 生产接短信服务商（TODO），此处只写 Redis（5 分钟有效），同号 60s 频控。
     */
    public Map<String, Object> sendSmsCode(String phone) {
        if (phone == null || !phone.matches("^1\\d{10}$")) {
            throw new BizException(400, "手机号格式不正确");
        }
        if (!redis.tryAcquire("tou:sms:limit:" + phone, 1, 60)) {
            throw new BizException(429, "发送过于频繁，请 60 秒后再试");
        }
        String code = devMode ? DEV_SMS_CODE : String.format("%06d", (int) (Math.random() * 1000000));
        redis.set(SMS_KEY_PREFIX + phone, code, Duration.ofMinutes(5));
        memoryCode.put(phone, code);
        // TODO(生产)：调用短信服务商下发验证码，不下发 code
        Map<String, Object> data = new HashMap<>();
        data.put("sent", true);
        if (devMode) {
            data.put("devCode", code);
            data.put("hint", "开发环境验证码固定为 123456");
        }
        return data;
    }

    /** 手机号 + 验证码登录：校验通过后自动注册，返回 {token, user} */
    public Map<String, Object> loginBySms(String phone, String code) {
        String cached = redis.get(SMS_KEY_PREFIX + phone);
        if (cached == null) {
            cached = memoryCode.get(phone);
        }
        boolean pass = devMode && DEV_SMS_CODE.equals(code) || code != null && code.equals(cached);
        if (!pass) {
            throw new BizException(400, "验证码错误或已过期");
        }
        // 查不到则自动注册
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>().eq(SysUser::getPhone, phone));
        if (user == null) {
            user = new SysUser();
            user.setPhone(phone);
            user.setNickname("用户" + phone.substring(7));
            user.setRole("USER");
            user.setStatus("NORMAL");
            userMapper.insert(user);
        }
        if (!"NORMAL".equals(user.getStatus())) {
            throw new BizException(403, "账号已被禁用");
        }
        redis.evict(SMS_KEY_PREFIX + phone);
        memoryCode.remove(phone);
        return tokenAndUser(user);
    }

    /** 组装登录响应：{token, user} */
    public Map<String, Object> tokenAndUser(SysUser user) {
        String name = user.getPhone() != null ? user.getPhone() : user.getUsername();
        String token = jwtUtil.issue(user.getUserId(), user.getRole(), name);
        Map<String, Object> data = new HashMap<>();
        data.put("token", token);
        data.put("user", user);
        return data;
    }

    public SysUser getById(Long userId) {
        SysUser user = userMapper.selectById(userId);
        if (user == null) {
            throw BizException.notFound("用户");
        }
        return user;
    }
}
