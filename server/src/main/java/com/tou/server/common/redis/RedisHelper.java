package com.tou.server.common.redis;

import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * Redis 助手：所有操作 try/catch 兜底——Redis 连接失败时应用仍可启动与运行，
 * 缓存/频控自动降级为直查数据库（落地页缓存与频控属于增强而非硬依赖）。
 */
@Slf4j
@Component
public class RedisHelper {

    private final StringRedisTemplate redis;

    public RedisHelper(StringRedisTemplate redis) {
        this.redis = redis;
    }

    /** 读缓存，失败返回 null */
    public String get(String key) {
        try {
            return redis.opsForValue().get(key);
        } catch (Exception e) {
            log.warn("Redis 读取失败，降级直查: {}", e.getMessage());
            return null;
        }
    }

    /** 写缓存（带 TTL），失败静默 */
    public void set(String key, String value, Duration ttl) {
        try {
            redis.opsForValue().set(key, value, ttl);
        } catch (Exception e) {
            log.warn("Redis 写入失败，跳过缓存: {}", e.getMessage());
        }
    }

    /** 删除缓存，失败静默 */
    public void evict(String key) {
        try {
            redis.delete(key);
        } catch (Exception e) {
            log.warn("Redis 删除失败: {}", e.getMessage());
        }
    }

    /**
     * 简单频控：窗口期内第一次调用返回 true，超过返回 false；Redis 故障时放行。
     * @param key 频控键
     * @param limit 窗口内允许次数
     * @param windowSeconds 窗口秒数
     */
    public boolean tryAcquire(String key, int limit, long windowSeconds) {
        try {
            Long count = redis.opsForValue().increment(key);
            if (count != null && count == 1L) {
                redis.expire(key, windowSeconds, TimeUnit.SECONDS);
            }
            return count == null || count <= limit;
        } catch (Exception e) {
            log.warn("Redis 频控失败，放行: {}", e.getMessage());
            return true;
        }
    }
}
