package com.tou.server.admin.controller;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tou.server.audit.service.AuditService;
import com.tou.server.card.entity.CardWriteTask;
import com.tou.server.card.entity.PhysicalCard;
import com.tou.server.card.mapper.CardWriteTaskMapper;
import com.tou.server.card.mapper.PhysicalCardMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PageResult;
import com.tou.server.common.R;
import com.tou.server.common.security.SecurityUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 后台写卡任务（ADR-003）：列表 / 标记写入完成 / 录入读写校验结果 / 填写批次号
 */
@RestController
@RequestMapping("/api/admin/write-tasks")
public class AdminWriteTaskController {

    private final CardWriteTaskMapper taskMapper;
    private final PhysicalCardMapper cardMapper;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public AdminWriteTaskController(CardWriteTaskMapper taskMapper, PhysicalCardMapper cardMapper,
                                    AuditService auditService, ObjectMapper objectMapper) {
        this.taskMapper = taskMapper;
        this.cardMapper = cardMapper;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    /** 写卡任务列表（可按状态筛选） */
    @GetMapping
    public R<PageResult<Map<String, Object>>> list(
            @RequestParam(value = "page", defaultValue = "1") long page,
            @RequestParam(value = "size", defaultValue = "10") long size,
            @RequestParam(value = "status", required = false) String status) {
        Page<CardWriteTask> p = taskMapper.selectPage(new Page<>(page, size),
                new LambdaQueryWrapper<CardWriteTask>()
                        .eq(status != null && !status.isBlank(), CardWriteTask::getStatus, status)
                        .orderByDesc(CardWriteTask::getCreatedAt));
        List<Map<String, Object>> list = p.getRecords().stream().map(this::toView).toList();
        return R.ok(new PageResult<>(list, p.getTotal(), page, size));
    }

    /** 标记写入完成：待写入 → 已写入 */
    @PostMapping("/{id}/complete")
    public R<Map<String, Object>> complete(@PathVariable Long id) {
        CardWriteTask task = mustGet(id);
        if (!"待写入".equals(task.getStatus())) {
            throw new BizException(400, "任务当前状态不可标记完成");
        }
        task.setStatus("已写入");
        task.setOperator(SecurityUtils.actor());
        task.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(task);
        auditService.log(SecurityUtils.actor(), "write_task.complete", "write_task:" + id, null);
        return R.ok(toView(task));
    }

    /** 录入读写校验结果：{result: 通过|失败, remark?}（逐张记录） */
    @PostMapping("/{id}/verify")
    public R<Map<String, Object>> verify(@PathVariable Long id,
                                         @RequestBody Map<String, Object> body) {
        CardWriteTask task = mustGet(id);
        if (!"已写入".equals(task.getStatus()) && !"校验失败".equals(task.getStatus())) {
            throw new BizException(400, "任务须先完成写入再录入校验结果");
        }
        String result = String.valueOf(body.getOrDefault("result", ""));
        if (!"通过".equals(result) && !"失败".equals(result)) {
            throw new BizException(400, "result 须为 通过 或 失败");
        }
        String remark = body.get("remark") != null ? String.valueOf(body.get("remark")) : null;
        task.setStatus("通过".equals(result) ? "校验通过" : "校验失败");
        task.setVerifyResult(result);
        task.setVerifyRemark(remark);
        task.setOperator(SecurityUtils.actor());
        task.setUpdatedAt(LocalDateTime.now());
        taskMapper.updateById(task);
        auditService.log(SecurityUtils.actor(), "write_task.verify", "write_task:" + id,
                "{\"result\":\"" + result + "\"}");
        return R.ok(toView(task));
    }

    /** 填写批次号：同步到实体卡 */
    @PostMapping("/{id}/batch")
    public R<Map<String, Object>> batch(@PathVariable Long id,
                                        @RequestBody Map<String, Object> body) {
        CardWriteTask task = mustGet(id);
        String batchNo = body.get("batch_no") != null ? String.valueOf(body.get("batch_no")) : null;
        if (batchNo == null || batchNo.isBlank()) {
            throw new BizException(400, "批次号不能为空");
        }
        PhysicalCard card = cardMapper.selectById(task.getCardId());
        if (card != null) {
            card.setBatchNo(batchNo);
            card.setUpdatedAt(LocalDateTime.now());
            cardMapper.updateById(card);
        }
        auditService.log(SecurityUtils.actor(), "write_task.batch", "write_task:" + id,
                "{\"batch_no\":\"" + batchNo + "\"}");
        return R.ok(toView(task));
    }

    private CardWriteTask mustGet(Long id) {
        CardWriteTask task = taskMapper.selectById(id);
        if (task == null) {
            throw BizException.notFound("写卡任务");
        }
        return task;
    }

    /** 任务视图：附加卡片 public_token 与批次号；write_payload 以摘要字符串下发 */
    private Map<String, Object> toView(CardWriteTask task) {
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("task_id", task.getTaskId());
        view.put("order_id", task.getOrderId());
        view.put("card_id", task.getCardId());
        view.put("status", task.getStatus());
        view.put("verify_result", task.getVerifyResult());
        view.put("verify_remark", task.getVerifyRemark());
        view.put("operator", task.getOperator());
        view.put("created_at", task.getCreatedAt());
        view.put("updated_at", task.getUpdatedAt());
        PhysicalCard card = cardMapper.selectById(task.getCardId());
        view.put("public_token", card != null ? card.getPublicToken() : null);
        view.put("batch_no", card != null ? card.getBatchNo() : null);
        // NDEF 写入内容摘要
        String payload = task.getWritePayload();
        if (payload != null) {
            try {
                @SuppressWarnings("unchecked")
                Map<String, Object> p = objectMapper.readValue(payload, Map.class);
                view.put("write_payload", "URI: " + p.getOrDefault("uri", "")
                        + (p.get("text") != null ? " | Text: " + p.get("text") : ""));
            } catch (Exception e) {
                view.put("write_payload", payload);
            }
        } else {
            view.put("write_payload", null);
        }
        return view;
    }
}
