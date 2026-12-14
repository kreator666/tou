package com.tou.server.design.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.tou.server.common.mybatis.JsonbTypeHandler;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 设计稿：artwork JSONB 存正反面图层（V7 网格或旧 mm 自由图层）；proof_status 待预检/通过/驳回
 */
@Data
@TableName(value = "card_design", autoResultMap = true)
public class CardDesign {

    @TableId(type = IdType.AUTO)
    private Long designId;
    private Long userId;
    private Long templateId;
    /** 正反面图层 JSON */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String artwork;
    /** 印刷导出快照（300dpi CMYK 打包供产线） */
    @TableField(typeHandler = JsonbTypeHandler.class)
    private String printSnapshot;
    /** 待预检 / 通过 / 驳回 */
    private String proofStatus;
    private String rejectReason;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    /** 保存时同步返回的服务端预检结果（非数据库字段） */
    @TableField(exist = false)
    private List<Map<String, Object>> precheck;
}
