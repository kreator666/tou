package com.tou.server.common;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.BindException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 全局异常处理：所有异常统一收敛为响应信封
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    /** 业务异常：HTTP 200 + 业务码 */
    @ExceptionHandler(BizException.class)
    public R<Void> biz(BizException e) {
        return R.error(e.getCode(), e.getMessage());
    }

    /** 参数校验失败 */
    @ExceptionHandler({MethodArgumentNotValidException.class, BindException.class})
    public R<Void> valid(BindException e) {
        String msg = e.getBindingResult().getFieldErrors().stream()
                .map(f -> f.getField() + " " + f.getDefaultMessage())
                .findFirst().orElse("参数校验失败");
        return R.error(400, msg);
    }

    /** 请求体解析失败 */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public R<Void> badBody(HttpMessageNotReadableException e) {
        return R.error(400, "请求体格式错误");
    }

    /** 未登录 / 登录失效 */
    @ExceptionHandler(AuthenticationException.class)
    @ResponseStatus(HttpStatus.UNAUTHORIZED)
    public R<Void> unauthorized(AuthenticationException e) {
        return R.error(401, "未登录或登录已失效");
    }

    /** 无权限（非 ADMIN 访问后台等） */
    @ExceptionHandler(AccessDeniedException.class)
    @ResponseStatus(HttpStatus.FORBIDDEN)
    public R<Void> forbidden(AccessDeniedException e) {
        return R.error(403, "无权限访问");
    }

    /** 上传超限 */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public R<Void> uploadSize(MaxUploadSizeExceededException e) {
        return R.error(400, "文件大小超出限制");
    }

    /** 静态资源不存在（交回 404，不打错误日志） */
    @ExceptionHandler(NoResourceFoundException.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    public R<Void> notFound(NoResourceFoundException e) {
        return R.error(404, "资源不存在");
    }

    /** 兜底：未知异常 */
    @ExceptionHandler(Exception.class)
    @ResponseStatus(HttpStatus.INTERNAL_SERVER_ERROR)
    public R<Void> unknown(Exception e) {
        log.error("未捕获异常", e);
        return R.error(500, "服务器内部错误");
    }
}
