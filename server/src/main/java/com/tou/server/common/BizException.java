package com.tou.server.common;

import lombok.Getter;

/**
 * 业务异常：code 写入响应信封，HTTP 状态保持 200（501 等槽位码除外由前端按 code 判断）
 */
@Getter
public class BizException extends RuntimeException {

    private final int code;

    public BizException(int code, String message) {
        super(message);
        this.code = code;
    }

    public BizException(String message) {
        this(400, message);
    }

    /** 常用：资源不存在 */
    public static BizException notFound(String what) {
        return new BizException(404, what + "不存在");
    }
}
