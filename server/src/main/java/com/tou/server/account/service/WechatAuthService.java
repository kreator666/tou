package com.tou.server.account.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import com.tou.server.common.BizException;
import com.tou.server.common.PublicTokenGenerator;
import com.tou.server.common.wechat.WechatApiClient;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * 微信小程序静默登录：code 调微信官方 jscode2session 换 openid，
 * 按 openid → unionid 查找或自动注册 C 端用户，复用 {token, user} 签发
 */
@Service
public class WechatAuthService {

    private final SysUserMapper userMapper;
    private final AccountService accountService;
    private final WechatApiClient wechatApiClient;

    public WechatAuthService(SysUserMapper userMapper, AccountService accountService,
                             WechatApiClient wechatApiClient) {
        this.userMapper = userMapper;
        this.accountService = accountService;
        this.wechatApiClient = wechatApiClient;
    }

    public Map<String, Object> login(String code) {
        WechatApiClient.WechatSession session = wechatApiClient.jscode2session(code);

        SysUser user = findOrRegister(session.openid(), session.unionid());
        if (!"NORMAL".equals(user.getStatus())) {
            throw new BizException(403, "账号已被禁用");
        }
        return accountService.tokenAndUser(user);
    }

    private SysUser findOrRegister(String openid, String unionid) {
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getWechatOpenid, openid)
                .last("LIMIT 1"));
        if (user == null && unionid != null) {
            user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                    .eq(SysUser::getWechatUnionid, unionid)
                    .last("LIMIT 1"));
            if (user != null) {
                user.setWechatOpenid(openid);
                user.setUpdatedAt(LocalDateTime.now());
                userMapper.updateById(user);
            }
        }
        if (user != null) {
            return user;
        }

        SysUser created = new SysUser();
        created.setWechatOpenid(openid);
        created.setWechatUnionid(unionid);
        created.setNickname("微信用户");
        created.setPublicToken(PublicTokenGenerator.generate());
        created.setRole("USER");
        created.setStatus("NORMAL");
        try {
            userMapper.insert(created);
            return created;
        } catch (DuplicateKeyException e) {
            SysUser raced = findByOpenidOrUnionid(openid, unionid);
            if (raced != null) {
                return raced;
            }
            throw e;
        }
    }

    private SysUser findByOpenidOrUnionid(String openid, String unionid) {
        SysUser user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getWechatOpenid, openid)
                .last("LIMIT 1"));
        if (user == null && unionid != null) {
            user = userMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                    .eq(SysUser::getWechatUnionid, unionid)
                    .last("LIMIT 1"));
        }
        return user;
    }
}
