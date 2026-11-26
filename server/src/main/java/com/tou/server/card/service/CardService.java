package com.tou.server.card.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.redis.RedisHelper;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.profile.entity.Profile;
import com.tou.server.profile.mapper.ProfileMapper;
import com.tou.server.profile.service.ProfileService;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 实体卡服务：我的卡片 / 卡背编号查询 / 激活绑定 / 挂失
 */
@Service
public class CardService {

    private final PhysicalCardMapper cardMapper;
    private final ProfileMapper profileMapper;
    private final ProfileService profileService;
    private final AuditService auditService;
    private final RedisHelper redis;

    public CardService(PhysicalCardMapper cardMapper, ProfileMapper profileMapper,
                       ProfileService profileService, AuditService auditService, RedisHelper redis) {
        this.cardMapper = cardMapper;
        this.profileMapper = profileMapper;
        this.profileService = profileService;
        this.auditService = auditService;
        this.redis = redis;
    }

    /** 我的卡片列表（按创建时间倒序） */
    public List<Map<String, Object>> mine(Long userId) {
        List<PhysicalCard> cards = cardMapper.selectList(new LambdaQueryWrapper<PhysicalCard>()
                .inSql(PhysicalCard::getOrderId,
                        "SELECT order_id FROM orders WHERE user_id = " + userId)
                .orderByDesc(PhysicalCard::getCreatedAt));
        return cards.stream().map(this::toView).toList();
    }

    /** 按卡背编号查询（激活前定位卡片） */
    public Map<String, Object> lookupByCardNo(String cardNo) {
        PhysicalCard card = cardMapper.selectOne(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getCardNo, cardNo));
        if (card == null) {
            throw BizException.notFound("卡片");
        }
        return toView(card);
    }

    /**
     * 激活绑定（ADR-008 幂等）：
     * - 已 active → 直接返回成功（出厂已自动绑定，收卡即用）
     * - inactive 且属于当前用户 → 绑定当前用户主名片并置 active（兼容空白卡库存场景）
     * - lost/disabled → 不可激活
     */
    public Map<String, Object> activate(Long userId, Long cardId) {
        PhysicalCard card = mustGet(cardId);
        if ("active".equals(card.getActivationStatus())) {
            // 幂等：出厂已绑定激活，直接返回
            return toView(card);
        }
        if (!"inactive".equals(card.getActivationStatus())) {
            throw new BizException(400, "当前卡片状态不可激活");
        }
        // 仅允许卡主（订单归属人）激活
        Long owner = cardMapper.selectCount(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getCardId, cardId)
                .inSql(PhysicalCard::getOrderId, "SELECT order_id FROM orders WHERE user_id = " + userId));
        if (owner == 0) {
            throw BizException.notFound("卡片");
        }
        Profile profile = profileService.getMineEntity(userId);
        if (profile == null) {
            throw new BizException(400, "请先创建名片再激活卡片");
        }
        card.setProfileId(profile.getProfileId());
        card.setActivationStatus("active");
        card.setUpdatedAt(LocalDateTime.now());
        cardMapper.updateById(card);
        redis.evict("tou:p:card:" + card.getPublicToken());
        auditService.log(SecurityUtils.actor(), "card.activate", "card:" + cardId,
                "{\"profile_id\":" + profile.getProfileId() + "}");
        return toView(card);
    }

    /** 挂失：activation_status → lost，落地页返回受限页，写审计 */
    public Map<String, Object> disable(Long userId, Long cardId) {
        PhysicalCard card = mustGet(cardId);
        // 仅允许卡主（订单归属人）挂失
        Long owner = cardMapper.selectCount(new LambdaQueryWrapper<PhysicalCard>()
                .eq(PhysicalCard::getCardId, cardId)
                .inSql(PhysicalCard::getOrderId, "SELECT order_id FROM orders WHERE user_id = " + userId));
        if (owner == 0) {
            throw BizException.notFound("卡片");
        }
        if ("lost".equals(card.getActivationStatus())) {
            throw new BizException(400, "卡片已处于挂失状态");
        }
        card.setActivationStatus("lost");
        card.setLostAt(LocalDateTime.now());
        card.setUpdatedAt(LocalDateTime.now());
        cardMapper.updateById(card);
        redis.evict("tou:p:card:" + card.getPublicToken());
        auditService.log(SecurityUtils.actor(), "card.disable", "card:" + cardId, null);
        return toView(card);
    }

    public PhysicalCard mustGet(Long cardId) {
        PhysicalCard card = cardMapper.selectById(cardId);
        if (card == null) {
            throw BizException.notFound("卡片");
        }
        return card;
    }

    /** 下发视图（含绑定名片名） */
    public Map<String, Object> toView(PhysicalCard card) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("card_id", card.getCardId());
        view.put("card_no", card.getCardNo());
        view.put("public_token", card.getPublicToken());
        view.put("activation_status", card.getActivationStatus());
        view.put("batch_no", card.getBatchNo());
        view.put("order_id", card.getOrderId());
        String boundName = null;
        if (card.getProfileId() != null) {
            Profile p = profileMapper.selectById(card.getProfileId());
            boundName = p != null ? p.getDisplayName() : null;
        }
        view.put("bound_profile_name", boundName);
        view.put("created_at", card.getCreatedAt());
        return view;
    }
}
