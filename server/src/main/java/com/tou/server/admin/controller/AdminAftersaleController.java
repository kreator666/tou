package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.tou.server.audit.service.AuditService;
import com.tou.server.card.entity.CardWriteTask;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.CardWriteTaskMapper;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.R;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.order.entity.Aftersale;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.mapper.AftersaleMapper;
import com.tou.server.order.mapper.OrdersMapper;
import org.springframework.transaction.annotation.Transactional;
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
 * 后台售后：列表 / 审核（通过/驳回）/ 换卡（旧 token 停用 + 新 token 新卡 + 新写卡任务）
 */
@RestController
@RequestMapping("/api/admin/aftersales")
public class AdminAftersaleController {

    private final AftersaleMapper aftersaleMapper;
    private final OrdersMapper ordersMapper;
    private final PhysicalCardMapper cardMapper;
    private final CardWriteTaskMapper writeTaskMapper;
    private final AuditService auditService;
    private final RedisHelper redis;

    public AdminAftersaleController(AftersaleMapper aftersaleMapper, OrdersMapper ordersMapper,
                                    PhysicalCardMapper cardMapper, CardWriteTaskMapper writeTaskMapper,
                                    AuditService auditService, RedisHelper redis) {
        this.aftersaleMapper = aftersaleMapper;
        this.ordersMapper = ordersMapper;
        this.cardMapper = cardMapper;
        this.writeTaskMapper = writeTaskMapper;
        this.auditService = auditService;
        this.redis = redis;
    }

    /** 售后列表（可按状态筛选） */
    @GetMapping
    public R<PageResult<Aftersale>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "10") long size,
            @RequestParam(value = "status", required = false) String status) {
        Page<Aftersale> p = aftersaleMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<Aftersale>()
                        .eq(status != null && !status.isBlank(), Aftersale::getStatus, status)
                        .orderByDesc(Aftersale::getCreatedAt));
        return R.ok(new PageResult<>(p.getRecords(), p.getTotal(), page, size));
    }

    /** 售后审核：通过 → 已通过；驳回 → 已驳回（订单回到已发货） */
    @PostMapping("/{id}/review")
    @Transactional
    public R<Aftersale> review(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        Aftersale aftersale = mustGet(id);
        if (!"待核验".equals(aftersale.getStatus())) {
            throw new BizException(400, "售后单当前状态不可审核");
        }
        boolean approve = Boolean.parseBoolean(String.valueOf(body.get("approve")));
        String reason = body.get("reason") != null ? String.valueOf(body.get("reason")) : null;
        aftersale.setStatus(approve ? "已通过" : "已驳回");
        aftersale.setRejectReason(approve ? null : reason);
        aftersale.setUpdatedAt(LocalDateTime.now());
        aftersaleMapper.updateById(aftersale);
        if (!approve) {
            // 驳回后订单回到已发货状态
            Orders order = ordersMapper.selectById(aftersale.getOrderId());
            if (order != null && "售后中".equals(order.getFulfillmentStatus())) {
                order.setFulfillmentStatus("已发货");
                order.setUpdatedAt(LocalDateTime.now());
                ordersMapper.updateById(order);
            }
        }
        auditService.log(SecurityUtils.actor(), approve ? "aftersale.approve" : "aftersale.reject",
                "aftersale:" + id, reason != null ? "{\"reason\":\"" + reason + "\"}" : null);
        return R.ok(aftersale);
    }

    /**
     * 售后换卡：旧卡停用（disabled）+ 新卡新 token + 新写卡任务；
     * 售后单 → 已换卡，订单回到制作中（重制）。
     */
    @PostMapping("/{id}/replace")
    @Transactional
    public R<Map<String, Object>> replace(@PathVariable Long id) {
        Aftersale aftersale = mustGet(id);
        if (!"已通过".equals(aftersale.getStatus())) {
            throw new BizException(400, "售后单须审核通过后才能换卡");
        }
        PhysicalCard oldCard = aftersale.getCardId() != null
                ? cardMapper.selectById(aftersale.getCardId()) : null;
        if (oldCard != null) {
            // 旧 token 停用，落地页立即失效
            oldCard.setActivationStatus("disabled");
            oldCard.setUpdatedAt(LocalDateTime.now());
            cardMapper.updateById(oldCard);
            redis.evict("tou:p:card:" + oldCard.getPublicToken());
        }
        // 新卡：新 public_token，继承旧卡绑定名片（用户无需重新激活）
        PhysicalCard newCard = new PhysicalCard();
        newCard.setCardNo("NO" + String.format("%08d", (int) (Math.random() * 100000000)));
        newCard.setOrderId(aftersale.getOrderId());
        newCard.setProfileId(oldCard != null ? oldCard.getProfileId() : null);
        newCard.setPublicToken(PublicTokenGenerator.generate());
        newCard.setNdefVersion("NTAG213");
        newCard.setActivationStatus(oldCard != null && oldCard.getProfileId() != null ? "active" : "inactive");
        cardMapper.insert(newCard);
        // 新写卡任务（ADR-003 重制也要走写卡流程）
        CardWriteTask task = new CardWriteTask();
        task.setOrderId(aftersale.getOrderId());
        task.setCardId(newCard.getCardId());
        task.setWritePayload("{\"uri\":\"" + "/c/" + newCard.getPublicToken() + "\"}");
        task.setStatus("待写入");
        writeTaskMapper.insert(task);
        // 售后单与订单状态
        aftersale.setStatus("已换卡");
        aftersale.setNewToken(newCard.getPublicToken());
        aftersale.setUpdatedAt(LocalDateTime.now());
        aftersaleMapper.updateById(aftersale);
        Orders order = ordersMapper.selectById(aftersale.getOrderId());
        if (order != null) {
            order.setFulfillmentStatus("制作中");
            order.setUpdatedAt(LocalDateTime.now());
            ordersMapper.updateById(order);
        }
        auditService.log(SecurityUtils.actor(), "aftersale.replace", "aftersale:" + id,
                "{\"old_card_id\":" + (oldCard != null ? oldCard.getCardId() : null)
                        + ",\"new_card_id\":" + newCard.getCardId() + "}");
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("new_token", newCard.getPublicToken());
        data.put("new_card_id", newCard.getCardId());
        return R.ok(data);
    }

    private Aftersale mustGet(Long id) {
        Aftersale aftersale = aftersaleMapper.selectById(id);
        if (aftersale == null) {
            throw BizException.notFound("售后单");
        }
        return aftersale;
    }
}
