package com.tou.server.config.service;

import com.tou.server.common.redis.RedisHelper;
import com.tou.server.config.entity.SysConfig;
import com.tou.server.config.mapper.SysConfigMapper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;

/**
 * 系统配置读取（ADR-005）：读取顺序 DB 覆盖 > 配置文件默认；
 * 带 60s Redis 缓存，后台改配置后主动失效。
 */
@Service
public class ConfigService {

    private static final String CACHE_PREFIX = "tou:cfg:";

    private final SysConfigMapper configMapper;
    private final RedisHelper redis;

    public ConfigService(SysConfigMapper configMapper, RedisHelper redis) {
        this.configMapper = configMapper;
        this.redis = redis;
    }

    /** 读字符串配置，缺省返回 defaultValue */
    public String get(String key, String defaultValue) {
        String cached = redis.get(CACHE_PREFIX + key);
        if (cached != null) {
            return cached;
        }
        SysConfig cfg = configMapper.selectById(key);
        String value = cfg != null ? cfg.getValue() : defaultValue;
        if (value != null) {
            redis.set(CACHE_PREFIX + key, value, Duration.ofSeconds(60));
        }
        return value;
    }

    /** 读 BigDecimal 配置（价格/运费） */
    public BigDecimal getDecimal(String key, String defaultValue) {
        return new BigDecimal(get(key, defaultValue));
    }

    /** 读 int 配置 */
    public int getInt(String key, int defaultValue) {
        try {
            return Integer.parseInt(get(key, String.valueOf(defaultValue)));
        } catch (NumberFormatException e) {
            return defaultValue;
        }
    }

    /** 读 boolean 配置 */
    public boolean getBool(String key, boolean defaultValue) {
        return Boolean.parseBoolean(get(key, String.valueOf(defaultValue)));
    }

    /** 改配置后失效缓存 */
    public void evict(String key) {
        redis.evict(CACHE_PREFIX + key);
    }
}
