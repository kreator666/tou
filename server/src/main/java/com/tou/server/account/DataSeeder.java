package com.tou.server.account;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.tou.server.account.entity.SysUser;
import com.tou.server.account.mapper.SysUserMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 数据种子：首次启动创建管理员账号 admin（BCrypt 存储，幂等，不覆盖已有密码）。
 * 初始密码取 admin.initial-password（环境变量 ADMIN_INITIAL_PASSWORD，默认仅用于本地开发）。
 */
@Slf4j
@Component
public class DataSeeder implements CommandLineRunner {

    private final SysUserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final String initialPassword;

    public DataSeeder(SysUserMapper userMapper, PasswordEncoder passwordEncoder,
                      @Value("${admin.initial-password:admin123}") String initialPassword) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.initialPassword = initialPassword;
    }

    @Override
    public void run(String... args) {
        Long count = userMapper.selectCount(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, "admin"));
        if (count == 0) {
            SysUser admin = new SysUser();
            admin.setUsername("admin");
            admin.setPassword(passwordEncoder.encode(initialPassword));
            admin.setNickname("系统管理员");
            admin.setRole("ADMIN");
            admin.setStatus("NORMAL");
            userMapper.insert(admin);
            log.info("种子数据：已创建管理员账号 admin");
        }
    }
}
