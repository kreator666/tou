package com.tou.server.holder.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.card.service.PublicCardService;
import com.tou.server.common.BizException;
import com.tou.server.holder.entity.SavedCard;
import com.tou.server.holder.mapper.SavedCardMapper;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 名片夹服务：保存收到的名片（幂等更新授权快照）、列表查询与删除
 */
@Service
public class HolderService {

    private final SavedCardMapper savedCardMapper;
    private final PublicCardService publicCardService;
    private final SysUserMapper userMapper;
    private final ObjectMapper objectMapper;

    public HolderService(SavedCardMapper savedCardMapper, PublicCardService publicCardService,
                         SysUserMapper userMapper, ObjectMapper objectMapper) {
        this.savedCardMapper = savedCardMapper;
        this.publicCardService = publicCardService;
        this.userMapper = userMapper;
        this.objectMapper = objectMapper;
    }

    /** 我收到的名片列表（按保存时间倒序） */
    public List<Map<String, Object>> listReceived(Long userId) {
        return savedCardMapper.selectList(new LambdaQueryWrapper<SavedCard>()
                        .eq(SavedCard::getOwnerUserId, userId)
                        .orderByDesc(SavedCard::getCreatedAt)
                        .orderByDesc(SavedCard::getId))
                .stream().map(this::toView).toList();
    }

    /** 按分享 token 保存名片到名片夹：复用公开解析与过滤，重复保存幂等更新快照 */
    public Map<String, Object> saveReceived(Long userId, String token) {
        if (token == null || token.isBlank()) {
            throw new BizException(400, "token 不能为空");
        }
        Map<String, Object> data = publicCardService.getCardData(token.trim());
        Long sourceUserId = resolveSourceUserId(data.get("ownerUserToken"));
        String snapshot = toJson(data);

        SavedCard existing = savedCardMapper.selectOne(new LambdaQueryWrapper<SavedCard>()
                .eq(SavedCard::getOwnerUserId, userId)
                .eq(SavedCard::getSourceToken, token.trim()));
        if (existing != null) {
            existing.setSourceUserId(sourceUserId);
            existing.setSnapshot(snapshot);
            savedCardMapper.updateById(existing);
            return toView(existing);
        }
        SavedCard card = new SavedCard();
        card.setOwnerUserId(userId);
        card.setSourceUserId(sourceUserId);
        card.setSourceToken(token.trim());
        card.setSnapshot(snapshot);
        try {
            savedCardMapper.insert(card);
        } catch (DuplicateKeyException e) {
            SavedCard raced = savedCardMapper.selectOne(new LambdaQueryWrapper<SavedCard>()
                    .eq(SavedCard::getOwnerUserId, userId)
                    .eq(SavedCard::getSourceToken, token.trim()));
            if (raced != null) {
                raced.setSourceUserId(sourceUserId);
                raced.setSnapshot(snapshot);
                savedCardMapper.updateById(raced);
                return toView(raced);
            }
            throw e;
        }
        return toView(card);
    }

    /** 移除收到的名片（仅本人可删） */
    public void deleteReceived(Long userId, Long id) {
        SavedCard card = savedCardMapper.selectById(id);
        if (card == null || !card.getOwnerUserId().equals(userId)) {
            throw BizException.notFound("收到的名片");
        }
        savedCardMapper.deleteById(id);
    }

    private Long resolveSourceUserId(Object ownerUserToken) {
        if (ownerUserToken == null) {
            return null;
        }
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getPublicToken, String.valueOf(ownerUserToken)));
        return user != null ? user.getUserId() : null;
    }

    private Map<String, Object> toView(SavedCard card) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", card.getId());
        view.put("owner_user_id", card.getOwnerUserId());
        view.put("source_user_id", card.getSourceUserId());
        view.put("source_token", card.getSourceToken());
        view.put("snapshot", parseJson(card.getSnapshot()));
        view.put("created_at", card.getCreatedAt());
        return view;
    }

    private Object parseJson(String json) {
        try {
            return objectMapper.readValue(json, JsonNode.class);
        } catch (Exception e) {
            return null;
        }
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new BizException(500, "名片快照保存失败");
        }
    }
}
