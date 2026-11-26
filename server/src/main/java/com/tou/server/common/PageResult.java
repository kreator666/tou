package com.tou.server.common;

import lombok.Data;

import java.util.List;

/**
 * 统一分页结构：{list, total, page, size}
 */
@Data
public class PageResult<T> {

    private List<T> list;
    private long total;
    private long page;
    private long size;

    public PageResult(List<T> list, long total, long page, long size) {
        this.list = list;
        this.total = total;
        this.page = page;
        this.size = size;
    }
}
