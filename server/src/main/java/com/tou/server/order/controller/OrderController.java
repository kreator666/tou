package com.tou.server.order.controller;

import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.order.service.OrderService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * 订单接口：下单（服务端计价）/ 列表 / 详情 / 模拟支付 / 申请售后
 */
@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    /** 下单：服务端按 SKU 当时单价计价并快照设计（ADR-005） */
    @PostMapping
    public R<Map<String, Object>> create(@RequestBody Map<String, Object> body) {
        return R.ok(orderService.create(SecurityUtils.currentUserId(), body));
    }

    /** 当前用户订单分页 */
    @GetMapping
    public R<PageResult<Map<String, Object>>> list(@RequestParam(value = "page", defaultValue = "1") long page,
                                                   @RequestParam(value = "size", defaultValue = "10") long size) {
        return R.ok(orderService.pageMine(SecurityUtils.currentUserId(), page, size));
    }

    /** 订单详情 */
    @GetMapping("/{id}")
    public R<Map<String, Object>> detail(@PathVariable Long id) {
        return R.ok(orderService.detail(SecurityUtils.currentUserId(), id));
    }

    /** dev 模拟支付成功：生成支付流水 + 实体卡（新 token）+ 写卡任务（ADR-003） */
    @PostMapping("/{id}/mock-pay")
    public R<Map<String, Object>> mockPay(@PathVariable Long id) {
        return R.ok(orderService.mockPay(SecurityUtils.currentUserId(), id));
    }

    /** 微信支付 v3 JSAPI 下单：返回 wx.requestPayment 参数（timeStamp/nonceStr/package/signType/paySign） */
    @PostMapping("/{id}/pay/wechat")
    public R<Map<String, Object>> payWechat(@PathVariable Long id) {
        return R.ok(orderService.payWithWechat(SecurityUtils.currentUserId(), id));
    }

    /** 申请售后：{type:错印|破损|芯片故障, reason} */
    @PostMapping("/{id}/aftersale")
    public R<Map<String, Object>> aftersale(@PathVariable Long id,
                                            @RequestBody(required = false) Map<String, String> body) {
        String type = body != null ? body.get("type") : null;
        String reason = body != null ? body.get("reason") : null;
        return R.ok(orderService.applyAftersale(SecurityUtils.currentUserId(), id, type, reason));
    }
}
