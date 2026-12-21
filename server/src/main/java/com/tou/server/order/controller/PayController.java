package com.tou.server.order.controller;

import com.tou.server.order.service.OrderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 微信支付回调：/api/pay/wechat/notify（匿名，验签后推进订单，幂等）
 */
@RestController
@RequestMapping("/api/pay")
public class PayController {

    private final OrderService orderService;

    public PayController(OrderService orderService) {
        this.orderService = orderService;
    }

    /**
     * 微信支付 v3 支付结果回调（匿名）：
     * Wechatpay 头验签 + 报文解密 → 幂等更新订单与支付流水；成功 {"code":"SUCCESS"}，失败带 message 供微信重推。
     */
    @PostMapping("/wechat/notify")
    public ResponseEntity<Map<String, Object>> wechatNotify(
            @RequestHeader(value = "Wechatpay-Timestamp", required = false) String timestamp,
            @RequestHeader(value = "Wechatpay-Nonce", required = false) String nonce,
            @RequestHeader(value = "Wechatpay-Signature", required = false) String signature,
            @RequestHeader(value = "Wechatpay-Serial", required = false) String serial,
            @RequestBody(required = false) String rawBody) {
        return orderService.handleWechatNotify(timestamp, nonce, signature, serial, rawBody);
    }
}
