package com.tou.server.pay.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.pay.entity.VirtualPayOrder;
import com.tou.server.pay.service.VirtualPayService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 微信小程序虚拟支付（米大师 2.0）
 */
@RestController
@RequestMapping("/api/pay/virtual")
public class VirtualPayController {

    private final VirtualPayService virtualPayService;

    public VirtualPayController(VirtualPayService virtualPayService) {
        this.virtualPayService = virtualPayService;
    }

    /** 下单准备：{sku_id, code} → {out_trade_no, sign_data, pay_sig, signature, mode} */
    @PostMapping("/prepare")
    public R<Map<String, Object>> prepare(@RequestBody Map<String, Object> body) {
        return R.ok(virtualPayService.prepare(SecurityUtils.currentUserId(), body));
    }

    /** 主动查单并补发货：{out_trade_no} → {out_trade_no, status, paid, member_type, member_expire_at, is_member} */
    @PostMapping("/query")
    public R<Map<String, Object>> query(@RequestBody Map<String, Object> body) {
        return R.ok(virtualPayService.query(SecurityUtils.currentUserId(), body));
    }

    /** 当前用户虚拟支付订单列表（倒序最多 50 条） */
    @GetMapping("/orders")
    public R<List<VirtualPayOrder>> orders() {
        return R.ok(virtualPayService.listOrders(SecurityUtils.currentUserId()));
    }

    /** 微信发货推送（匿名）：兼容 XML / JSON，返回 ErrCode/ErrMsg */
    @PostMapping(value = "/notify", produces = {MediaType.APPLICATION_XML_VALUE, MediaType.APPLICATION_JSON_VALUE})
    public ResponseEntity<String> notify(@RequestBody(required = false) String rawBody) {
        return virtualPayService.handleNotify(rawBody);
    }
}
