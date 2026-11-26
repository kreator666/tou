package com.tou.server.theme.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.common.R;
import com.tou.server.theme.entity.Theme;
import com.tou.server.theme.mapper.ThemeMapper;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 主题：启用主题列表（M1 上线商务/极简科技，日漫/美漫 M2）
 */
@RestController
@RequestMapping("/api/themes")
public class ThemeController {

    private final ThemeMapper themeMapper;

    public ThemeController(ThemeMapper themeMapper) {
        this.themeMapper = themeMapper;
    }

    /** 启用主题列表 */
    @GetMapping
    public R<List<Theme>> list() {
        return R.ok(themeMapper.selectList(new LambdaQueryWrapper<Theme>()
                .eq(Theme::getAvailability, "ENABLED")
                .orderByAsc(Theme::getThemeId)));
    }
}
