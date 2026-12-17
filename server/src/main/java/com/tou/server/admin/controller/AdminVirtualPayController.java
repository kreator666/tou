package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.account.service.AccountService;
import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import com.tou.server.pay.entity.VirtualPayOrder;
import com.tou.server.pay.mapper.VirtualPayOrderMapper;
import com.tou.server.pay.service.VirtualPayService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 后台会员订单（微信虚拟支付）：全量列表 / 单笔向微信查单同步。
 * 微信侧仅提供按单号 query_order，无全量拉单接口，列表以本地 virtual_pay_order 为准。
 */
@RestController
@RequestMapping("/api/admin/virtual-orders")
public class AdminVirtualPayController {

    private final VirtualPayOrderMapper orderMapper;
    private final SysUserMapper userMapper;
    private final VirtualPayService virtualPayService;

    public AdminVirtualPayController(VirtualPayOrderMapper orderMapper,
                                     SysUserMapper userMapper,
                                     VirtualPayService virtualPayService) {
        this.orderMapper = orderMapper;
        this.userMapper = userMapper;
        this.virtualPayService = virtualPayService;
    }

    /** 会员订单列表（可按状态、订单号模糊筛选） */
    @GetMapping
    public R<PageResult<Map<String, Object>>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "10") long size,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "out_trade_no", required = false) String outTradeNo) {
        Page<VirtualPayOrder> p = orderMapper.selectPage(new Page<>(page, size), new LambdaQueryWrapper<VirtualPayOrder>()
                .eq(status != null && !status.isBlank(), VirtualPayOrder::getStatus, status)
                .like(outTradeNo != null && !outTradeNo.isBlank(), VirtualPayOrder::getOutTradeNo, outTradeNo)
                .orderByDesc(VirtualPayOrder::getCreatedAt)
                .orderByDesc(VirtualPayOrder::getOutTradeNo));
        List<Map<String, Object>> list = p.getRecords().stream().map(this::toAdminView).toList();
        return R.ok(new PageResult<>(list, p.getTotal(), page, size));
    }

    /** 单笔同步：向微信核实支付状态，已支付未发货则补发货并发放会员 */
    @PostMapping("/{outTradeNo}/sync")
    public R<Map<String, Object>> sync(@PathVariable String outTradeNo) {
        return R.ok(virtualPayService.adminSync(outTradeNo));
    }

    /** 管理端会员订单视图：附加用户昵称与当前会员状态，openid 脱敏 */
    private Map<String, Object> toAdminView(VirtualPayOrder order) {
        SysUser user = userMapper.selectById(order.getUserId());
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("out_trade_no", order.getOutTradeNo());
        view.put("user_id", order.getUserId());
        view.put("user_nickname", user != null ? user.getNickname() : null);
        view.put("member_type", user != null ? user.getMemberType() : null);
        view.put("is_member", user != null && AccountService.isMember(user));
        view.put("openid", maskOpenid(order.getOpenid()));
        view.put("sku_id", order.getSkuId());
        view.put("product_id", order.getProductId());
        view.put("goods_price", order.getGoodsPrice());
        view.put("env", order.getEnv());
        view.put("status", order.getStatus());
        view.put("wx_order_id", order.getWxOrderId());
        view.put("paid_at", order.getPaidAt());
        view.put("delivered_at", order.getDeliveredAt());
        view.put("created_at", order.getCreatedAt());
        return view;
    }

    private String maskOpenid(String openid) {
        if (openid == null || openid.length() <= 10) {
            return openid;
        }
        return openid.substring(0, 6) + "****" + openid.substring(openid.length() - 4);
    }
}
