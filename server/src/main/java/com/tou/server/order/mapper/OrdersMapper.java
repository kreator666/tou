package com.tou.server.order.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.tou.server.order.entity.Orders;
import org.apache.ibatis.annotations.Mapper;

/**
 * orders Mapper
 */
@Mapper
public interface OrdersMapper extends BaseMapper<Orders> {
}
