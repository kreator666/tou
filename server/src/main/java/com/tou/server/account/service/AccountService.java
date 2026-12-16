package com.tou.server.account.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.security.JwtUtil;
import com.tou.server.config.service.ConfigService;
import com.tou.server.profile.ProfileSchema;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.mapper.ProfileMapper;
import com.tou.server.theme.entity.Theme;
import com.tou.server.theme.mapper.ThemeMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 账号服务：微信静默登录（WechatAuthService）+ 手机号/邮箱密码注册登录 + JWT。
 * 短信验证码登录待接入真实短信服务商后开放，已移除 dev 固定验证码模拟逻辑。
 */
@Slf4j
@Service
public class AccountService {

    private static final String PHONE_RE = "^1\\d{10}$";
    private static final String EMAIL_RE = "^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$";

    public static final String CACHE_USER_PREFIX = "tou:p:user:";

    private final SysUserMapper userMapper;
    private final ProfileMapper profileMapper;
    private final ThemeMapper themeMapper;
    private final ConfigService configService;
    private final ObjectMapper objectMapper;
    private final JwtUtil jwtUtil;
    private final RedisHelper redis;
    private final PasswordEncoder passwordEncoder;
    private final boolean passwordRegisterEnabled;
    private final String defaultH5BaseUrl;

    public AccountService(SysUserMapper userMapper, ProfileMapper profileMapper,
                          ThemeMapper themeMapper, ConfigService configService,
                          ObjectMapper objectMapper, JwtUtil jwtUtil, RedisHelper redis,
                          PasswordEncoder passwordEncoder,
                          @Value("${auth.password-register-enabled:true}") boolean passwordRegisterEnabled,
                          @Value("${h5.base-url}") String defaultH5BaseUrl) {
        this.userMapper = userMapper;
        this.profileMapper = profileMapper;
        this.themeMapper = themeMapper;
        this.configService = configService;
        this.objectMapper = objectMapper;
        this.jwtUtil = jwtUtil;
        this.redis = redis;
        this.passwordEncoder = passwordEncoder;
        this.passwordRegisterEnabled = passwordRegisterEnabled;
        this.defaultH5BaseUrl = defaultH5BaseUrl;
    }

    public boolean isPasswordRegisterEnabled() {
        return passwordRegisterEnabled;
    }

    /** 发送短信验证码：待接入真实短信服务商，当前未开放 */
    public Map<String, Object> sendSmsCode(String phone) {
        throw new BizException(403, "短信验证码登录暂未开放，请使用微信一键登录");
    }

    /** 手机号 + 验证码登录：待接入真实短信服务商，当前未开放 */
    public Map<String, Object> loginBySms(String phone, String code) {
        throw new BizException(403, "短信验证码登录暂未开放，请使用微信一键登录");
    }

    /**
     * 手机号/邮箱 + 密码注册（ADR-010）：注册即登录，返回 {token, user}。
     * TODO(生产)：注册前应短信/邮箱二次验证防冒占，与短信服务商/SMTP 一并接入。
     */
    public Map<String, Object> register(String account, String password) {
        if (!passwordRegisterEnabled) {
            throw new BizException(403, "账号注册暂未开放，请使用微信一键登录");
        }
        boolean byPhone = accountType(account) == AccountType.PHONE;
        if (password == null || password.length() < 8 || password.length() > 64) {
            throw new BizException(400, "密码长度需 8-64 位");
        }
        SysUser exists = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(byPhone ? SysUser::getPhone : SysUser::getEmail, account));
        if (exists != null) {
            throw new BizException(400, byPhone ? "该手机号已注册" : "该邮箱已注册");
        }
        SysUser user = new SysUser();
        if (byPhone) {
            user.setPhone(account);
            user.setNickname("用户" + account.substring(7));
        } else {
            user.setEmail(account);
            String local = account.split("@")[0];
            user.setNickname(local.length() > 64 ? local.substring(0, 64) : local);
        }
        user.setPassword(passwordEncoder.encode(password));
        user.setPublicToken(PublicTokenGenerator.generate());
        user.setRole("USER");
        user.setStatus("NORMAL");
        userMapper.insert(user);
        return tokenAndUser(user);
    }

    /** 手机号/邮箱 + 密码登录（ADR-010）：账号不存在与密码错误统一报错，防账号探测 */
    public Map<String, Object> loginByPassword(String account, String password) {
        boolean byPhone = accountType(account) == AccountType.PHONE;
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(byPhone ? SysUser::getPhone : SysUser::getEmail, account));
        // 密码为 null = 验证码自动注册账号（未设密码），同样归入统一报错
        if (user == null || user.getPassword() == null
                || !passwordEncoder.matches(password, user.getPassword())) {
            throw new BizException(400, "账号或密码错误");
        }
        if (!"NORMAL".equals(user.getStatus())) {
            throw new BizException(403, "账号已被禁用");
        }
        return tokenAndUser(user);
    }

    /** 组装登录响应：{token, user} */
    public Map<String, Object> tokenAndUser(SysUser user) {
        String name = user.getPhone() != null ? user.getPhone()
                : user.getEmail() != null ? user.getEmail() : user.getUsername();
        String token = jwtUtil.issue(user.getUserId(), user.getRole(), name);
        Map<String, Object> data = new HashMap<>();
        data.put("token", token);
        data.put("user", toUserView(user));
        return data;
    }

    public SysUser getById(Long userId) {
        SysUser user = userMapper.selectById(userId);
        if (user == null) {
            throw BizException.notFound("用户");
        }
        return user;
    }

    /** 确保用户拥有唯一主页 public_token（存量空值兜底生成） */
    public String ensurePublicToken(SysUser user) {
        if (user.getPublicToken() != null && !user.getPublicToken().isBlank()) {
            return user.getPublicToken();
        }
        String token = PublicTokenGenerator.generate();
        user.setPublicToken(token);
        userMapper.update(null, new LambdaUpdateWrapper<SysUser>()
                .eq(SysUser::getUserId, user.getUserId())
                .set(SysUser::getPublicToken, token));
        return token;
    }

    /** 当前用户信息（补充 theme_code 与 public_token） */
    public Map<String, Object> me(Long userId) {
        SysUser user = getById(userId);
        ensurePublicToken(user);
        return toUserView(user);
    }

    /** 读取公共信息资产；为空时用最近一张名片字段初始化并落库 */
    public Map<String, Object> getAssets(Long userId) {
        SysUser user = getById(userId);
        Map<String, Object> assets = parseAssets(user.getIdentityAssets());
        if (assets.isEmpty()) {
            Profile latest = profileMapper.selectOne(new LambdaQueryWrapper<Profile>()
                    .eq(Profile::getUserId, userId)
                    .orderByDesc(Profile::getUpdatedAt)
                    .orderByDesc(Profile::getProfileId)
                    .last("LIMIT 1"));
            if (latest != null) {
                assets = fromProfile(latest);
                saveAssets(userId, assets);
            }
        }
        return assets;
    }

    /** 保存公共信息资产，并失效该用户唯一主页缓存 */
    public Map<String, Object> updateAssets(Long userId, Map<String, Object> body) {
        SysUser user = getById(userId);
        ProfileSchema.validateAssets(body);
        Map<String, Object> normalized = new LinkedHashMap<>();
        for (String key : ProfileSchema.IDENTITY_FIELDS) {
            Object value = body.get(key);
            if (value instanceof String s) {
                normalized.put(key, s.trim());
            }
        }
        saveAssets(userId, normalized);
        evictUserCache(user);
        return normalized;
    }

    /** 用户唯一公开主页：{public_token, path, url} */
    public Map<String, Object> homepage(Long userId) {
        SysUser user = getById(userId);
        String token = ensurePublicToken(user);
        String base = configService.get("h5_base_url", defaultH5BaseUrl);
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        Profile current = profileMapper.selectOne(new LambdaQueryWrapper<Profile>()
                .eq(Profile::getUserId, userId)
                .orderByDesc(Profile::getIsActive)
                .orderByDesc(Profile::getUpdatedAt)
                .orderByDesc(Profile::getProfileId)
                .last("LIMIT 1"));
        data.put("public_token", token);
        data.put("path", "/u/" + token);
        data.put("url", base + "/u/" + token);
        data.put("profile_id", current != null ? current.getProfileId() : null);
        return data;
    }

    /** 主题偏好：兼容数值 themeId 或字符串 code（如 glass-night） */
    public void updateTheme(Long userId, Map<String, Object> body) {
        Object raw = body.get("themeId") != null ? body.get("themeId")
                : body.get("theme_id") != null ? body.get("theme_id")
                : body.get("code") != null ? body.get("code") : body.get("theme_code");
        if (raw == null || String.valueOf(raw).isBlank()) {
            throw new BizException(400, "themeId 或 code 不能为空");
        }
        Theme theme;
        if (raw instanceof Number n) {
            theme = themeMapper.selectById(n.longValue());
        } else {
            String s = String.valueOf(raw).trim();
            if (s.chars().allMatch(Character::isDigit)) {
                theme = themeMapper.selectById(Long.valueOf(s));
            } else {
                theme = themeMapper.selectOne(new LambdaQueryWrapper<Theme>().eq(Theme::getCode, s));
            }
        }
        if (theme == null || !"ENABLED".equals(theme.getAvailability())) {
            throw BizException.notFound("主题不存在或未启用");
        }
        userMapper.update(null, new LambdaUpdateWrapper<SysUser>()
                .eq(SysUser::getUserId, userId)
                .set(SysUser::getThemeId, theme.getThemeId())
                .set(SysUser::getUpdatedAt, LocalDateTime.now()));
        evictUserCache(getById(userId));
    }

    /** 实体 → 下发视图：蛇形键，附带 theme_code */
    public Map<String, Object> toUserView(SysUser user) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("user_id", user.getUserId());
        view.put("phone", user.getPhone());
        view.put("email", user.getEmail());
        view.put("username", user.getUsername());
        view.put("nickname", user.getNickname());
        view.put("avatar", user.getAvatar());
        view.put("theme_id", user.getThemeId());
        Theme theme = user.getThemeId() != null ? themeMapper.selectById(user.getThemeId()) : null;
        view.put("theme_code", theme != null ? theme.getCode() : null);
        view.put("public_token", user.getPublicToken());
        view.put("role", user.getRole());
        view.put("status", user.getStatus());
        view.put("member_type", user.getMemberType());
        view.put("member_since", user.getMemberSince());
        view.put("member_expire_at", user.getMemberExpireAt());
        view.put("is_member", isMember(user));
        view.put("created_at", user.getCreatedAt());
        view.put("updated_at", user.getUpdatedAt());
        return view;
    }

    /** 是否有效会员：member_type 非空，且未设到期时间（终生会员）或到期时间晚于当前时间 */
    public static boolean isMember(SysUser user) {
        return user.getMemberType() != null && !user.getMemberType().isBlank()
                && (user.getMemberExpireAt() == null || user.getMemberExpireAt().isAfter(OffsetDateTime.now()));
    }

    private void saveAssets(Long userId, Map<String, Object> assets) {
        try {
            SysUser update = new SysUser();
            update.setUserId(userId);
            update.setIdentityAssets(objectMapper.writeValueAsString(assets));
            update.setUpdatedAt(LocalDateTime.now());
            userMapper.updateById(update);
        } catch (Exception e) {
            log.error("保存信息资产失败 userId={}", userId, e);
            throw new BizException(500, "信息资产保存失败");
        }
    }

    private Map<String, Object> fromProfile(Profile p) {
        Map<String, Object> assets = new LinkedHashMap<>();
        assets.put("name", p.getDisplayName());
        putIfNotBlank(assets, "role", p.getTitle());
        putIfNotBlank(assets, "org", p.getCompany());
        putIfNotBlank(assets, "bio", p.getBio());
        putIfNotBlank(assets, "avatar", p.getAvatar());
        for (Map<String, Object> contact : parseContacts(p.getContacts())) {
            Object type = contact.get("type");
            Object value = contact.get("value");
            if (type != null && value != null && ProfileSchema.IDENTITY_FIELDS.contains(String.valueOf(type))) {
                putIfNotBlank(assets, String.valueOf(type), String.valueOf(value));
            }
        }
        return assets;
    }

    private void putIfNotBlank(Map<String, Object> map, String key, String value) {
        if (value != null && !value.isBlank()) {
            map.put(key, value);
        }
    }

    private Map<String, Object> parseAssets(String json) {
        if (json == null || json.isBlank()) {
            return new LinkedHashMap<>();
        }
        try {
            Map<String, Object> map = objectMapper.readValue(json, Map.class);
            return map != null ? new LinkedHashMap<>(map) : new LinkedHashMap<>();
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    private List<Map<String, Object>> parseContacts(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<Map<String, Object>> list = objectMapper.readValue(json, List.class);
            return list != null ? list : List.of();
        } catch (Exception e) {
            return List.of();
        }
    }

    private void evictUserCache(SysUser user) {
        if (user != null && user.getPublicToken() != null) {
            redis.evict(CACHE_USER_PREFIX + user.getPublicToken());
        }
    }

    /** 账号格式识别：手机号或邮箱，非法直接 400 */
    private enum AccountType {
        PHONE, EMAIL
    }

    private AccountType accountType(String account) {
        if (account != null && account.matches(PHONE_RE)) {
            return AccountType.PHONE;
        }
        if (account != null && account.matches(EMAIL_RE)) {
            return AccountType.EMAIL;
        }
        throw new BizException(400, "账号需为手机号或邮箱");
    }
}
