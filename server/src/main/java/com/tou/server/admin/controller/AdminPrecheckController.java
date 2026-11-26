package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.mapper.CardDesignMapper;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.mapper.OrdersMapper;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 后台设计预检（人工双保险，架构 4.4）：列表 / 详情 / 通过 / 驳回
 */
@RestController
@RequestMapping("/api/admin/prechecks")
public class AdminPrecheckController {

    private final CardDesignMapper designMapper;
    private final OrdersMapper ordersMapper;
    private final SysUserMapper userMapper;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public AdminPrecheckController(CardDesignMapper designMapper, OrdersMapper ordersMapper,
                                   SysUserMapper userMapper, AuditService auditService,
                                   ObjectMapper objectMapper) {
        this.designMapper = designMapper;
        this.ordersMapper = ordersMapper;
        this.userMapper = userMapper;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    /** 预检列表（默认待预检） */
    @GetMapping
    public R<PageResult<Map<String, Object>>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "10") long size,
            @RequestParam(value = "proof_status", required = false) String proofStatus) {
        Page<CardDesign> p = designMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<CardDesign>()
                        .eq(proofStatus != null && !proofStatus.isBlank(),
                                CardDesign::getProofStatus, proofStatus)
                        .orderByDesc(CardDesign::getCreatedAt));
        List<Map<String, Object>> list = p.getRecords().stream().map(this::toView).toList();
        return R.ok(new PageResult<>(list, p.getTotal(), page, size));
    }

    /** 预检详情 */
    @GetMapping("/{id}")
    public R<Map<String, Object>> detail(@PathVariable Long id) {
        return R.ok(toView(mustGet(id)));
    }

    /** 预检审核：通过 / 驳回（记录原因） */
    @PostMapping("/{id}/review")
    public R<Map<String, Object>> review(@PathVariable Long id,
                                         @RequestBody Map<String, Object> body) {
        CardDesign design = mustGet(id);
        if (!"待预检".equals(design.getProofStatus())) {
            throw new BizException(400, "该设计当前状态不可审核");
        }
        boolean approve = Boolean.parseBoolean(String.valueOf(body.get("approve")));
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")) : null;
        design.setProofStatus(approve ? "通过" : "驳回");
        design.setRejectReason(approve ? null : reason);
        design.setUpdatedAt(LocalDateTime.now());
        designMapper.updateById(design);
        auditService.log(SecurityUtils.actor(), approve ? "design.approve" : "design.reject",
                "design:" + id, reason != null ? "{\"reason\":\"" + reason + "\"}" : null);
        return R.ok(toView(design));
    }

    private CardDesign mustGet(Long id) {
        CardDesign design = designMapper.selectById(id);
        if (design == null) {
            throw BizException.notFound("设计稿");
        }
        return design;
    }

    /** 预检单视图：附加关联订单与用户昵称 */
    private Map<String, Object> toView(CardDesign design) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("design_id", design.getDesignId());
        view.put("template_id", design.getTemplateId());
        view.put("proof_status", design.getProofStatus());
        view.put("reject_reason", design.getRejectReason());
        view.put("created_at", design.getCreatedAt());
        try {
            view.put("artwork", objectMapper.readValue(design.getArtwork(), Object.class));
        } catch (Exception e) {
            view.put("artwork", null);
        }
        // 关联订单（设计被哪个订单引用）
        List<Orders> orders = ordersMapper.selectList(new LambdaQueryWrapper<Orders>()
                .eq(Orders::getDesignId, design.getDesignId())
                .orderByDesc(Orders::getCreatedAt).last("LIMIT 1"));
        view.put("order_id", orders.isEmpty() ? null : orders.get(0).getOrderId());
        SysUser user = userMapper.selectById(design.getUserId());
        view.put("user_nickname", user != null ? user.getNickname() : null);
        return view;
    }
}
