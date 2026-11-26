package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.audit.entity.AuditLog;
import com.tou.server.audit.mapper.AuditLogMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.mapper.OrdersMapper;
import com.tou.server.order.service.OrderService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 后台订单：列表 / 详情（含时间线）/ 审核通过驳回 / 发货回填 / 取消，状态变化全部写审计
 */
@RestController
@RequestMapping("/api/admin/orders")
public class AdminOrderController {

    private final OrdersMapper ordersMapper;
    private final SysUserMapper userMapper;
    private final AuditLogMapper auditLogMapper;
    private final AuditService auditService;
    private final OrderService orderService;

    public AdminOrderController(OrdersMapper ordersMapper, SysUserMapper userMapper,
                                AuditLogMapper auditLogMapper, AuditService auditService,
                                OrderService orderService) {
        this.ordersMapper = ordersMapper;
        this.userMapper = userMapper;
        this.auditLogMapper = auditLogMapper;
        this.auditService = auditService;
        this.orderService = orderService;
    }

    /** 订单列表（可按支付/履约状态筛选） */
    @GetMapping
    public R<PageResult<Map<String, Object>>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "10") long size,
            @RequestParam(value = "payment_status", required = false) String paymentStatus,
            @RequestParam(value = "fulfillment_status", required = false) String fulfillmentStatus) {
        Page<Orders> p = ordersMapper.selectPage(new Page<>(page, size), new LambdaQueryWrapper<Orders>()
                .eq(paymentStatus != null && !paymentStatus.isBlank(), Orders::getPaymentStatus, paymentStatus)
                .eq(fulfillmentStatus != null && !fulfillmentStatus.isBlank(),
                        Orders::getFulfillmentStatus, fulfillmentStatus)
                .orderByDesc(Orders::getCreatedAt));
        List<Map<String, Object>> list = p.getRecords().stream().map(this::toAdminView).toList();
        return R.ok(new PageResult<>(list, p.getTotal(), page, size));
    }

    /** 订单详情（含状态时间线） */
    @GetMapping("/{id}")
    public R<Map<String, Object>> detail(@PathVariable Long id) {
        Orders order = mustGet(id);
        Map<String, Object> view = toAdminView(order);
        view.put("timeline", timeline(id));
        return R.ok(view);
    }

    /** 审核：通过 → 制作中；驳回 → 已取消并记录原因 */
    @PostMapping("/{id}/audit")
    @Transactional
    public R<Map<String, Object>> audit(@PathVariable Long id,
                                        @RequestBody Map<String, Object> body) {
        Orders order = mustGet(id);
        if (!"待审核".equals(order.getFulfillmentStatus())) {
            throw new BizException(400, "订单当前状态不可审核");
        }
        boolean approve = Boolean.parseBoolean(String.valueOf(body.get("approve")));
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")) : null;
        order.setFulfillmentStatus(approve ? "制作中" : "已取消");
        order.setRejectReason(approve ? null : reason);
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);
        auditService.log(SecurityUtils.actor(), approve ? "order.approve" : "order.reject",
                "order:" + id, reason != null ? "{\"reason\":\"" + reason + "\"}" : null);
        return R.ok(orderService.toView(order));
    }

    /** 发货回填物流单号：制作中 → 已发货 */
    @PostMapping("/{id}/ship")
    @Transactional
    public R<Map<String, Object>> ship(@PathVariable Long id,
                                       @RequestBody Map<String, Object> body) {
        Orders order = mustGet(id);
        if (!"制作中".equals(order.getFulfillmentStatus())) {
            throw new BizException(400, "订单当前状态不可发货");
        }
        String logisticsNo = body.get("logistics_no") != null
                ? String.valueOf(body.get("logistics_no")) : null;
        if (logisticsNo == null || logisticsNo.isBlank()) {
            throw new BizException(400, "物流单号不能为空");
        }
        order.setFulfillmentStatus("已发货");
        order.setLogisticsNo(logisticsNo);
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);
        auditService.log(SecurityUtils.actor(), "order.ship", "order:" + id,
                "{\"logistics_no\":\"" + logisticsNo + "\"}");
        return R.ok(orderService.toView(order));
    }

    /** 取消订单（未发货前） */
    @PostMapping("/{id}/cancel")
    @Transactional
    public R<Map<String, Object>> cancel(@PathVariable Long id) {
        Orders order = mustGet(id);
        if ("已发货".equals(order.getFulfillmentStatus()) || "已签收".equals(order.getFulfillmentStatus())) {
            throw new BizException(400, "已发货订单不可取消");
        }
        order.setFulfillmentStatus("已取消");
        order.setUpdatedAt(LocalDateTime.now());
        ordersMapper.updateById(order);
        auditService.log(SecurityUtils.actor(), "order.cancel", "order:" + id, null);
        return R.ok(orderService.toView(order));
    }

    private Orders mustGet(Long id) {
        Orders order = ordersMapper.selectById(id);
        if (order == null) {
            throw BizException.notFound("订单");
        }
        return order;
    }

    /** 管理端订单视图：附加用户昵称 */
    private Map<String, Object> toAdminView(Orders order) {
        Map<String, Object> view = new LinkedHashMap<>(orderService.toView(order));
        SysUser user = userMapper.selectById(order.getUserId());
        view.put("user_nickname", user != null ? user.getNickname() : null);
        return view;
    }

    /** 状态时间线：来自审计日志 */
    private List<Map<String, Object>> timeline(Long orderId) {
        List<AuditLog> logs = auditLogMapper.selectList(new LambdaQueryWrapper<AuditLog>()
                .eq(AuditLog::getTarget, "order:" + orderId)
                .orderByAsc(AuditLog::getCreatedAt));
        List<Map<String, Object>> timeline = new ArrayList<>();
        for (AuditLog log : logs) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("status", log.getAction());
            item.put("ts", log.getCreatedAt());
            item.put("remark", log.getDetail());
            timeline.add(item);
        }
        return timeline;
    }
}
