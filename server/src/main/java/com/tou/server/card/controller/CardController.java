package com.tou.server.card.controller;

import com.tou.server.card.service.CardService;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 实体卡接口：我的卡片 / 卡背编号查询 / 激活 / 挂失
 */
@RestController
@RequestMapping("/api/cards")
public class CardController {

    private final CardService cardService;

    public CardController(CardService cardService) {
        this.cardService = cardService;
    }

    /** 我的卡片列表 */
    @GetMapping("/mine")
    public R<List<Map<String, Object>>> mine() {
        return R.ok(cardService.mine(SecurityUtils.currentUserId()));
    }

    /** 按卡背编号查询（激活前定位卡片） */
    @GetMapping("/lookup")
    public R<Map<String, Object>> lookup(@RequestParam("card_no") String cardNo) {
        return R.ok(cardService.lookupByCardNo(cardNo));
    }

    /** 激活绑定：绑定当前用户主名片 */
    @PostMapping("/{id}/activate")
    public R<Map<String, Object>> activate(@PathVariable Long id) {
        return R.ok(cardService.activate(SecurityUtils.currentUserId(), id));
    }

    /** 挂失（二次确认后调用），写审计日志 */
    @PostMapping("/{id}/disable")
    public R<Map<String, Object>> disable(@PathVariable Long id) {
        return R.ok(cardService.disable(SecurityUtils.currentUserId(), id));
    }
}
