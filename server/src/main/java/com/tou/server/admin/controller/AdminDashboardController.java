package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.common.R;
import com.tou.server.design.entity.CardDesign;
import com.tou.server.design.mapper.CardDesignMapper;
import com.tou.server.order.entity.Orders;
import com.tou.server.order.mapper.OrdersMapper;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 后台仪表盘：今日订单 / 待预检 / 待发货 / 售后中 + 近 7 日订单趋势
 */
@RestController
@RequestMapping("/api/admin/dashboard")
public class AdminDashboardController {

    private final OrdersMapper ordersMapper;
    private final CardDesignMapper designMapper;

    public AdminDashboardController(OrdersMapper ordersMapper, CardDesignMapper designMapper) {
        this.ordersMapper = ordersMapper;
        this.designMapper = designMapper;
    }

    @GetMapping
    public R<Map<String, Object>> dashboard() {
        LocalDateTime todayStart = LocalDate.now().atStartOfDay();
        Map<String, Object> data = new LinkedHashMap<>();
        // 今日订单数
        data.put("today_orders", ordersMapper.selectCount(new LambdaQueryWrapper<Orders>()
                .ge(Orders::getCreatedAt, todayStart)));
        // 待预检设计数
        data.put("pending_precheck", designMapper.selectCount(new LambdaQueryWrapper<CardDesign>()
                .eq(CardDesign::getProofStatus, "待预检")));
        // 待发货（制作中）订单数
        data.put("pending_shipment", ordersMapper.selectCount(new LambdaQueryWrapper<Orders>()
                .eq(Orders::getFulfillmentStatus, "制作中")));
        // 售后中订单数
        data.put("in_aftersale", ordersMapper.selectCount(new LambdaQueryWrapper<Orders>()
                .eq(Orders::getFulfillmentStatus, "售后中")));
        // 近 7 日订单趋势
        List<Map<String, Object>> trend = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate day = LocalDate.now().minusDays(i);
            Long count = ordersMapper.selectCount(new LambdaQueryWrapper<Orders>()
                    .ge(Orders::getCreatedAt, day.atStartOfDay())
                    .lt(Orders::getCreatedAt, day.plusDays(1).atStartOfDay()));
            Map<String, Object> point = new LinkedHashMap<>();
            point.put("date", day.format(DateTimeFormatter.ISO_LOCAL_DATE));
            point.put("orders", count);
            trend.add(point);
        }
        data.put("trend", trend);
        return R.ok(data);
    }
}
