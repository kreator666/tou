package com.tou.server.design.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.common.R;
import com.tou.server.design.entity.Template;
import com.tou.server.design.mapper.TemplateMapper;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 模板库：按分类筛选（business/tech/anime/comic）
 */
@RestController
@RequestMapping("/api/templates")
public class TemplateController {

    private final TemplateMapper templateMapper;

    public TemplateController(TemplateMapper templateMapper) {
        this.templateMapper = templateMapper;
    }

    /** 模板列表（可选分类筛选） */
    @GetMapping
    public R<List<Template>> list(@RequestParam(value = "category", required = false) String category) {
        return R.ok(templateMapper.selectList(new LambdaQueryWrapper<Template>()
                .eq(Template::getStatus, "ENABLED")
                .eq(category != null && !category.isBlank(), Template::getCategory, category)
                .orderByAsc(Template::getTemplateId)));
    }
}
