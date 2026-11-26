package com.tou.server.order.controller;

import com.tou.server.common.R;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 支付回调（TODO 占位）。
 * TODO(正式环境)：微信支付回调 /api/pay/wechat/notify——验签、更新订单与支付流水、写审计。
 */
@RestController
@RequestMapping("/api/pay")
public class PayController {

    /** 微信支付回调（M1 未接入，仅占位） */
    @PostMapping("/wechat/notify")
    public R<Void> wechatNotify() {
        return R.error(501, "微信支付暂未接入，dev 环境请使用 /api/orders/{id}/mock-pay");
    }
}
