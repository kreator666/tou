package com.tou.server.media.controller;

import com.tou.server.common.BizException;
import com.tou.server.common.R;
import com.tou.server.config.service.ConfigService;
import com.tou.server.media.entity.Media;
import com.tou.server.media.mapper.MediaMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * 媒体上传：
 * - 图片：存本地 data/uploads/（OSS 直传留 TODO），返回 URL
 * - 视频（ADR-006 修订）：仅动态区背景短视频局部恢复——sys_config.video_enabled=true 时允许，
 *   白名单 mp4/mov/webm、≤20MB、本地存储；完整视频功能（转码/多码率/VOD）仍暂停。
 *   时长 ≤15 秒由前端约束（服务端不解析视频流）。
 */
@RestController
@RequestMapping("/api/media")
public class MediaController {

    /** 允许的图片类型 */
    private static final Set<String> IMAGE_EXT = Set.of("jpg", "jpeg", "png", "webp", "gif");
    /** 动态区背景视频白名单（ADR-006 修订） */
    private static final Set<String> VIDEO_EXT = Set.of("mp4", "mov", "webm");
    /** 视频大小上限 20MB */
    private static final long VIDEO_MAX_BYTES = 20L * 1024 * 1024;

    private final MediaMapper mediaMapper;
    private final ConfigService configService;
    private final String uploadDir;

    public MediaController(MediaMapper mediaMapper, ConfigService configService,
                           @Value("${upload.dir}") String uploadDir) {
        this.mediaMapper = mediaMapper;
        this.configService = configService;
        this.uploadDir = uploadDir;
    }

    /**
     * 上传：multipart file + type（cover/gallery/avatar/anim/video）。
     * 视频：ADR-006 修订——仅动态区背景短视频局部恢复（开关 sys_config.video_enabled）。
     */
    @PostMapping("/uploads")
    public R<Map<String, Object>> upload(@RequestParam("file") MultipartFile file,
                                         @RequestParam(value = "type", defaultValue = "gallery") String type,
                                         @RequestParam(value = "profile_id", required = false) Long profileId) {
        if (file.isEmpty()) {
            throw new BizException(400, "文件不能为空");
        }
        String original = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String ext = original.contains(".")
                ? original.substring(original.lastIndexOf('.') + 1).toLowerCase() : "";
        // H5/浏览器 blob 上传时文件名可能是 "blob" 无扩展名，回退用 Content-Type 判断
        if (ext.isEmpty() || "blob".equals(original.toLowerCase())) {
            String ct = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
            if (ct.startsWith("image/")) {
                ext = ct.substring("image/".length());
            } else if (ct.startsWith("video/")) {
                ext = ct.substring("video/".length());
            }
        }

        boolean isVideo = "video".equals(type) || VIDEO_EXT.contains(ext);
        if (isVideo) {
            // ADR-006 修订：仅动态区背景短视频（≤15s 前端约束/≤20MB/mp4·mov·webm/本地存储）；
            // 完整视频功能（转码/多码率/长视频/VOD）仍暂停
            if (!configService.getBool("video_enabled", false)) {
                throw new BizException(501, "视频功能暂未开放");
            }
            if (!VIDEO_EXT.contains(ext)) {
                throw new BizException(400, "视频仅支持 mp4/mov/webm 格式");
            }
            if (file.getSize() > VIDEO_MAX_BYTES) {
                throw new BizException(400, "视频大小不能超过 20MB");
            }
            type = "video";
        } else if (!IMAGE_EXT.contains(ext)) {
            throw new BizException(400, "仅支持图片上传（jpg/png/webp/gif）");
        }

        // 存本地 data/uploads/yyyyMM/uuid.ext；TODO(生产)：改 OSS 直传 + CDN 域名
        String month = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMM"));
        String filename = UUID.randomUUID().toString().replace("-", "") + "." + ext;
        File dir = new File(uploadDir, month).getAbsoluteFile();
        if (!dir.exists() && !dir.mkdirs()) {
            throw new BizException(500, "上传目录创建失败");
        }
        try {
            // 必须绝对路径：transferTo 相对路径会落到容器临时目录
            file.transferTo(new File(dir, filename));
        } catch (Exception e) {
            throw new BizException(500, "文件保存失败");
        }
        String url = "/uploads/" + month + "/" + filename;

        // 落 media 记录（anim 类型供落地页动画配置）
        Media media = new Media();
        media.setProfileId(profileId);
        media.setType(type);
        media.setSource("upload");
        media.setMediaUrl(url);
        media.setCoverUrl(url);
        mediaMapper.insert(media);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("media_id", media.getMediaId());
        data.put("url", url);
        data.put("type", type);
        return R.ok(data);
    }
}
