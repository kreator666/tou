package com.tou.server.order.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.tou.server.order.entity.PaymentRecord;
import org.apache.ibatis.annotations.Mapper;

/**
 * payment_record Mapper
 */
@Mapper
public interface PaymentRecordMapper extends BaseMapper<PaymentRecord> {
}
