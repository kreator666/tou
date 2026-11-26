package com.tou.server.common;

import java.security.SecureRandom;

/**
 * public_token 生成器：128bit 安全随机数 → base62 编码（约 22 字符）。
 * 用于 NFC 卡公开短链，索引唯一，防遍历（PRD 八）。
 */
public final class PublicTokenGenerator {

    private static final char[] BASE62 =
            "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".toCharArray();
    private static final SecureRandom RANDOM = new SecureRandom();

    private PublicTokenGenerator() {
    }

    /** 生成 128bit 随机 base62 token（22 字符，128/6≈21.4 向上取整） */
    public static String generate() {
        // 128bit = 16 字节
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        // 转无符号大整数后按 base62 编码
        java.math.BigInteger bi = new java.math.BigInteger(1, bytes);
        StringBuilder sb = new StringBuilder(22);
        java.math.BigInteger radix = java.math.BigInteger.valueOf(62);
        while (bi.signum() > 0) {
            java.math.BigInteger[] dr = bi.divideAndRemainder(radix);
            sb.append(BASE62[dr[1].intValue()]);
            bi = dr[0];
        }
        // 左补零到 22 字符，保证定长
        while (sb.length() < 22) {
            sb.append('0');
        }
        return sb.toString();
    }
}
