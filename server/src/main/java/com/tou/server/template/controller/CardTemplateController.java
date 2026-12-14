package com.tou.server.template.controller;

import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import com.tou.server.template.service.CardTemplateService;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 我的模板：用户自存名片排版模板列表 / 保存 / 删除
 */
@RestController
@RequestMapping("/api/card-templates")
public class CardTemplateController {

    private final CardTemplateService cardTemplateService;

    public CardTemplateController(CardTemplateService cardTemplateService) {
        this.cardTemplateService = cardTemplateService;
    }

    /** 当前用户自存模板列表（倒序） */
    @GetMapping
    public R<List<Map<String, Object>>> list() {
        return R.ok(cardTemplateService.listMine(SecurityUtils.currentUserId()));
    }

    /** 保存模板（无 id 新增，带本人 id 覆盖更新），返回完整模板对象 */
    @PostMapping
    public R<Map<String, Object>> save(@RequestBody Map<String, Object> body) {
        return R.ok(cardTemplateService.save(SecurityUtils.currentUserId(), body));
    }

    /** 删除模板（仅本人可删） */
    @DeleteMapping("/{id}")
    public R<Void> delete(@PathVariable Long id) {
        cardTemplateService.delete(SecurityUtils.currentUserId(), id);
        return R.ok();
    }
}
