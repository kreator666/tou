package com.tou.server.common;

import lombok.Data;

/**
 * 统一响应信封：{code:0, message:"ok", data:...}
 */
@Data
public class R<T> {

    /** 业务码：0 成功；非 0 失败（501=功能未开放槽位，4xx 对齐 HTTP 语义） */
    private int code;
    private String message;
    private T data;

    public static <T> R<T> ok(T data) {
        R<T> r = new R<>();
        r.code = 0;
        r.message = "ok";
        r.data = data;
        return r;
    }

    public static R<Void> ok() {
        return ok(null);
    }

    public static <T> R<T> error(int code, String message) {
        R<T> r = new R<>();
        r.code = code;
        r.message = message;
        return r;
    }
}
