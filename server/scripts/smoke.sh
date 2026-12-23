#!/usr/bin/env bash
# 透 TOU 后端冒烟脚本：admin 登录 → 密码注册/登录（ADR-010）→
# 创建名片 → 激活拿 token → /api/p/{token} → 微信静默登录 / URL Scheme / 微信收卡 →
# 公开配置 → 保存设计 → 商品 SKU 管理与按 SKU 计价（V11）→ 下单 → mock-pay → admin 审核 → 写卡任务 → 发货回填 →
# 我的模板（V9）→ 微信小程序虚拟支付（V12 米大师 2.0：会员 SKU / 鉴权与参数校验 / 双签名 HMAC 自测）
# 用法：bash scripts/smoke.sh [base_url]   （默认 http://localhost:8080，亦支持 BASE_URL 环境变量）
# 可选全链路环境变量（服务端指向可控微信桩或沙箱时）：
#   VP_E2E_CODE=<jscode2session 可用 code>  VP_EXPECT_APP_KEY=<AppKey>  VP_EXPECT_SESSION_KEY=<session_key>
#   VP_E2E_NOTIFY=1（桩侧将订单置为已支付时，追加 XML/JSON 推送、幂等与会员到账断言）
# 注意（Windows Git Bash）：
#   1. curl 内联中文参数会被转码 → 含中文的请求体一律写临时文件 --data-binary
#   2. Python stdin 默认 GBK → JSON 提取一律读响应落盘文件（UTF-8）
set -euo pipefail

BASE="${1:-${BASE_URL:-http://localhost:8080}}"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# 每次运行使用独立手机号，避免验证码频控干扰
PHONE="138$(date +%s | tail -c 9)"

# 断言辅助：检查响应中包含期望片段
check() {
  local name="$1"; local haystack="$2"; local needle="$3"
  if echo "$haystack" | grep -qF "$needle"; then
    echo "[PASS] $name"
    PASS=$((PASS+1))
  else
    echo "[FAIL] $name"
    echo "  期望包含: $needle"
    echo "  实际响应: $(echo "$haystack" | head -c 400)"
    FAIL=$((FAIL+1))
  fi
}

# 从最近一次响应（落盘文件）提取字段
jsonget() {
  python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(eval('d'+sys.argv[2]))" \
    "$TMP/last.json" "$1" 2>/dev/null
}

# 数值断言：避免 BigDecimal 序列化 78 / 78.0 / 78.00 差异
check_num() {
  local name="$1"; local file="$2"; local expr="$3"; local expected="$4"
  local actual
  actual=$(python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(eval('d'+sys.argv[2]))" "$file" "$expr" 2>/dev/null || echo "ERR")
  if python -c "import sys;sys.exit(0 if abs(float(sys.argv[1])-float(sys.argv[2]))<1e-6 else 1)" "$actual" "$expected" 2>/dev/null; then
    echo "[PASS] $name ($actual)"; PASS=$((PASS+1))
  else
    echo "[FAIL] $name: 期望 $expected，实际 $actual"; FAIL=$((FAIL+1))
  fi
}

# POST JSON（body 走文件；响应同时落盘）
post() { # url token payload_file
  local args=(-s -X POST "$BASE$1" -H 'Content-Type: application/json')
  [ -n "${2:-}" ] && args+=(-H "Authorization: Bearer $2")
  [ -n "${3:-}" ] && args+=(--data-binary @"$3")
  curl "${args[@]}" | tee "$TMP/last.json"
}

# GET（响应落盘）
get() { # url token
  if [ -n "${2:-}" ]; then
    curl -s "$BASE$1" -H "Authorization: Bearer $2" | tee "$TMP/last.json"
  else
    curl -s "$BASE$1" | tee "$TMP/last.json"
  fi
}

# PUT JSON（body 走文件；响应同时落盘）
put() { # url token payload_file
  curl -s -X PUT "$BASE$1" -H "Authorization: Bearer $2" \
    -H 'Content-Type: application/json' --data-binary @"$3" | tee "$TMP/last.json"
}

# DELETE（响应落盘）
del() { # url token
  curl -s -X DELETE "$BASE$1" -H "Authorization: Bearer $2" | tee "$TMP/last.json"
}

echo "=== 0. 健康检查 ==="
for i in $(seq 1 30); do
  if curl -sf "$BASE/api/config/public" > /dev/null 2>&1; then break; fi
  sleep 2
done

echo "=== 1. admin 登录 ==="
ADMIN_USER="${ADMIN_USER:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin123}"
python -c "import json,sys;json.dump({'username':sys.argv[1],'password':sys.argv[2]},open(sys.argv[3],'w'))" \
  "$ADMIN_USER" "$ADMIN_PASSWORD" "$TMP/admin.json"
ADMIN_RES=$(post /api/admin/auth/login "" "$TMP/admin.json")
check "admin 登录" "$ADMIN_RES" '"code":0'
ADMIN_TOKEN=$(jsonget "['data']['token']")

echo "=== 2. 认证：短信模拟登录已关闭 + 密码注册/登录（ADR-010）==="
echo "{\"phone\":\"$PHONE\"}" > "$TMP/sms.json"
SMS_RES=$(post /api/auth/sms-code "" "$TMP/sms.json")
check "短信验证码登录未开放（已移除模拟验证码）" "$SMS_RES" '"code":403'
echo "{\"phone\":\"$PHONE\",\"code\":\"123456\"}" > "$TMP/login.json"
LOGIN_RES=$(post /api/auth/login "" "$TMP/login.json")
check "123456 验证码登录被拒绝" "$LOGIN_RES" '"code":403'

REG_PHONE="137$(date +%s | tail -c 9)"
echo "{\"account\":\"$REG_PHONE\",\"password\":\"pass123456\"}" > "$TMP/regp.json"
REGP_RES=$(post /api/auth/register "" "$TMP/regp.json")
check "手机号密码注册（注册即登录）" "$REGP_RES" '"code":0'
USER_TOKEN=$(jsonget "['data']['token']")
PWD_RES=$(post /api/auth/login-password "" "$TMP/regp.json")
check "手机号密码登录" "$PWD_RES" '"code":0'

REG_PHONE_2="136$(date +%s | tail -c 9)"
echo "{\"account\":\"$REG_PHONE_2\",\"password\":\"pass123456\"}" > "$TMP/regp2.json"
USER2_REG_RES=$(post /api/auth/register "" "$TMP/regp2.json")
check "第二用户密码注册（收卡/越权测试）" "$USER2_REG_RES" '"code":0'
USER2_TOKEN=$(jsonget "['data']['token']")
USER2_ID=$(jsonget "['data']['user']['user_id']")

REG_EMAIL="smoke$(date +%s)@tou.dev"
echo "{\"account\":\"$REG_EMAIL\",\"password\":\"pass123456\"}" > "$TMP/reg.json"
REG_RES=$(post /api/auth/register "" "$TMP/reg.json")
check "邮箱注册（注册即登录）" "$REG_RES" '"code":0'
check "注册返回 email 字段" "$REG_RES" "\"email\":\"$REG_EMAIL\""
echo '{"account":"smoke@tou.dev","password":"wrong-pass"}' > "$TMP/bad.json"
BAD_RES=$(post /api/auth/login-password "" "$TMP/bad.json")
check "密码错误被拒绝" "$BAD_RES" '"code":400'
DUP_RES=$(post /api/auth/register "" "$TMP/reg.json")
check "重复注册被拒绝" "$DUP_RES" '"code":400'

echo "=== 3. 创建名片 ==="
cat > "$TMP/profile.json" <<'EOF'
{"display_name":"张三","title":"产品经理","company":"透科技","bio":"让每一次碰面都有回响",
 "avatar":"/uploads/demo/avatar.png",
 "contacts":[
   {"type":"wechat","value":"zhangsan-wx","visibility":"public"},
   {"type":"phone","value":"13800000001","visibility":"click"},
   {"type":"email","value":"zhangsan@secret.com","visibility":"private"}],
 "visibility":{"bio":"public"}}
EOF
PROFILE_RES=$(post /api/profiles "$USER_TOKEN" "$TMP/profile.json")
check "创建名片" "$PROFILE_RES" '"code":0'
PROFILE_ID=$(jsonget "['data']['profile_id']")
# ADR-008：名片即时可用——profiles/mine 必须带 public_token
MINE_RES=$(get /api/profiles/mine "$USER_TOKEN")
check "profiles/mine 返回 public_token" "$MINE_RES" '"public_token"'
PROFILE_TOKEN=$(jsonget "['data']['public_token']")
PT_RES=$(get "/api/p/$PROFILE_TOKEN")
check "名片 token 落地页 cardStatus=ACTIVE" "$PT_RES" '"cardStatus":"ACTIVE"'
check "名片 token 落地页 displayName" "$PT_RES" '"displayName":"张三"'

echo "=== 3.5 动态展示区配置（ADR-006 修订）==="
# PUT template 模式 + 2 个装饰
cat > "$TMP/dyn.json" <<'EOF'
{"dynamic_config":{"mode":"template","template_id":"biz-navy",
 "decorations":[{"id":"star","x":0.82,"y":0.15,"scale":1.0},{"id":"dot","x":0.1,"y":0.9,"scale":1.5}]}}
EOF
DYN_RES=$(curl -s -X PUT "$BASE/api/profiles/$PROFILE_ID" -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' --data-binary @"$TMP/dyn.json" | tee "$TMP/last.json")
check "PUT dynamic_config（template+2装饰）" "$DYN_RES" '"code":0'
# PUT 后缓存已失效，/api/p 应下发新配置
DYN_P_RES=$(get "/api/p/$PROFILE_TOKEN")
check "落地页 dynamicConfig 下发" "$DYN_P_RES" '"dynamicConfig"'
check "dynamicConfig 含 template_id" "$DYN_P_RES" '"template_id":"biz-navy"'
check "dynamicConfig 含 decorations" "$DYN_P_RES" '"decorations"'
# mode 非法 → 400
echo '{"dynamic_config":{"mode":"hologram"}}' > "$TMP/dyn_bad.json"
DYN_BAD_RES=$(curl -s -X PUT "$BASE/api/profiles/$PROFILE_ID" -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' --data-binary @"$TMP/dyn_bad.json")
check "mode 非法被 400 拒绝" "$DYN_BAD_RES" '"code":400'
# video 模式缺 video_url → 400
echo '{"dynamic_config":{"mode":"video"}}' > "$TMP/dyn_nourl.json"
DYN_NOUR_RES=$(curl -s -X PUT "$BASE/api/profiles/$PROFILE_ID" -H "Authorization: Bearer $USER_TOKEN" \
  -H 'Content-Type: application/json' --data-binary @"$TMP/dyn_nourl.json")
check "video 缺 video_url 被 400 拒绝" "$DYN_NOUR_RES" '"code":400'
# 小 mp4（伪造头部即可，仅校验扩展名/大小）→ 200
printf '\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom' > "$TMP/clip.mp4"
VID_RES=$(curl -s -X POST "$BASE/api/media/uploads" -H "Authorization: Bearer $USER_TOKEN" \
  -F "file=@$TMP/clip.mp4" -F "type=video" | tee "$TMP/last.json")
check "video_enabled=true 上传 mp4 成功" "$VID_RES" '"type":"video"'
# 21MB 假视频 → 400
head -c 22020096 /dev/zero > "$TMP/big.mp4"
BIG_RES=$(curl -s -X POST "$BASE/api/media/uploads" -H "Authorization: Bearer $USER_TOKEN" \
  -F "file=@$TMP/big.mp4" -F "type=video")
check "21MB 视频被 400 拒绝" "$BIG_RES" '"code":400'

echo "=== 3.8 碰头 V7：用户资产 / 多名片切换 / 唯一主页 / 名片夹 ==="
ME_RES=$(get /api/users/me "$USER_TOKEN")
check "users/me 返回 public_token 与 theme_code" "$ME_RES" '"public_token"'
USER_HOME_TOKEN=$(jsonget "['data']['public_token']")
THEME_SET_RES=$(echo '{"code":"glass-night"}' > "$TMP/theme.json"; put /api/users/me/theme "$USER_TOKEN" "$TMP/theme.json")
check "按 code 切换主题 glass-night" "$THEME_SET_RES" '"code":0'
ME_THEME_RES=$(get /api/users/me "$USER_TOKEN")
check "users/me 返回 theme_code=glass-night" "$ME_THEME_RES" '"theme_code":"glass-night"'
HOME_RES=$(get /api/users/me/homepage "$USER_TOKEN")
check "homepage 返回唯一主页路径" "$HOME_RES" "\"path\":\"/u/$USER_HOME_TOKEN\""
check "homepage 返回完整 url" "$HOME_RES" "\"/u/$USER_HOME_TOKEN\""

ASSETS_INIT_RES=$(get /api/users/me/assets "$USER_TOKEN")
check "资产为空时按最近名片初始化 name" "$ASSETS_INIT_RES" '"name":"张三"'
cat > "$TMP/assets.json" <<'EOF'
{"name":"张三","role":"资深产品经理","org":"碰头科技","website":"https://tou.example.com"}
EOF
ASSETS_PUT_RES=$(put /api/users/me/assets "$USER_TOKEN" "$TMP/assets.json")
check "保存公共信息资产" "$ASSETS_PUT_RES" '"code":0'
ASSETS_BAD_RES=$(echo '{"role":"缺姓名"}' > "$TMP/assets_bad.json"; put /api/users/me/assets "$USER_TOKEN" "$TMP/assets_bad.json")
check "资产缺 name 被 400 拒绝" "$ASSETS_BAD_RES" '"code":400'

cat > "$TMP/profile_v7.json" <<'EOF'
{"orientation":"landscape","layout_mode":"free","layout_preset":"asymmetric",
 "theme_key":"spectrum","show_prefixes":true,
 "surface_config":{"style":"frosted","strength":65,"color":"#245778"},
 "avatar_config":{"visible":true,"position":"br"},
 "layout_items":[{"id":"name","field":"name","x":10,"y":20,"size":32,"hidden":false},
                 {"id":"role","field":"role","x":10,"y":40,"size":16,"hidden":false}],
 "share_fields":["name","role","phone"],
 "back_art":{"type":"portfolio","media_url":"/uploads/demo/work.png","title":"作品集"}}
EOF
P2_RES=$(post /api/profiles "$USER_TOKEN" "$TMP/profile_v7.json")
check "从信息资产初始化第二张名片" "$P2_RES" '"title":"资深产品经理"'
check "第二张名片默认非当前" "$P2_RES" '"is_active":false'
PROFILE_ID_2=$(jsonget "['data']['profile_id']")
LIST_RES=$(get /api/profiles "$USER_TOKEN")
LIST_COUNT=$(python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(len(d['data']))" "$TMP/last.json" 2>/dev/null || echo 0)
check "多名片列表共 2 张" "$LIST_COUNT" "2"

check "非法 orientation 被 400 拒绝" "$(echo '{"orientation":"diagonal"}' > "$TMP/bad_ori.json"; put "/api/profiles/$PROFILE_ID_2" "$USER_TOKEN" "$TMP/bad_ori.json")" '"code":400'
check "layout_items.size 越界被 400 拒绝" "$(echo '{"layout_items":[{"id":"name","x":10,"y":20,"size":50}]}' > "$TMP/bad_item.json"; put "/api/profiles/$PROFILE_ID_2" "$USER_TOKEN" "$TMP/bad_item.json")" '"code":400'
check "surface_config.strength 越界被 400 拒绝" "$(echo '{"surface_config":{"style":"frosted","strength":120}}' > "$TMP/bad_surface.json"; put "/api/profiles/$PROFILE_ID_2" "$USER_TOKEN" "$TMP/bad_surface.json")" '"code":400'

ACT2_RES=$(post "/api/profiles/$PROFILE_ID_2/activate" "$USER_TOKEN")
check "切换第二张名片为当前" "$ACT2_RES" '"is_active":true'
HP_P_RES=$(get "/api/p/$USER_HOME_TOKEN")
check "用户主页 token 解析到第二张名片" "$HP_P_RES" '"title":"资深产品经理"'
check "用户主页下发 orientation/layoutMode/themeKey" "$HP_P_RES" '"layoutMode":"free"'
check "用户主页下发 ownerUserToken" "$HP_P_RES" "\"ownerUserToken\":\"$USER_HOME_TOKEN\""
check "用户主页 themeToken=glass-night" "$HP_P_RES" '"name":"glass-night"'
if echo "$HP_P_RES" | grep -q '"company"'; then
  echo "[FAIL] share_fields 白名单外字段未下发"; FAIL=$((FAIL+1))
else
  echo "[PASS] share_fields 白名单外字段未下发"; PASS=$((PASS+1))
fi

THEMES_RES=$(get /api/themes "$USER_TOKEN")
check "启用主题包含 glass-day" "$THEMES_RES" '"code":"glass-day"'
if echo "$THEMES_RES" | grep -q '"code":"business"'; then
  echo "[FAIL] 旧主题 business 已停用"; FAIL=$((FAIL+1))
else
  echo "[PASS] 旧主题 business 已停用"; PASS=$((PASS+1))
fi

# 用户 2 收卡到名片夹（幂等保存 + 越权删除保护）
echo "{\"token\":\"$USER_HOME_TOKEN\"}" > "$TMP/save_card.json"
SAVE1_RES=$(post /api/holder/received "$USER2_TOKEN" "$TMP/save_card.json")
check "保存名片到名片夹" "$SAVE1_RES" '"code":0'
SAVED_ID=$(jsonget "['data']['id']")
SAVE2_RES=$(post /api/holder/received "$USER2_TOKEN" "$TMP/save_card.json")
check "重复保存幂等返回同一 id" "$SAVE2_RES" "\"id\":$SAVED_ID"
RECV_LIST=$(get /api/holder/received "$USER2_TOKEN")
RECV_COUNT=$(python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(len(d['data']))" "$TMP/last.json" 2>/dev/null || echo 0)
check "名片夹列表共 1 张" "$RECV_COUNT" "1"
check "他人不能删除我的名片" "$(del "/api/profiles/$PROFILE_ID" "$USER2_TOKEN")" '"code":404'
DEL_SAVED_RES=$(del "/api/holder/received/$SAVED_ID" "$USER2_TOKEN")
check "删除名片夹收到名片" "$DEL_SAVED_RES" '"code":0'
RECV_EMPTY=$(get /api/holder/received "$USER2_TOKEN")
check "名片夹已清空" "$RECV_EMPTY" '"data":[]'

echo "=== 3.9 NFC 碰卡收卡链路：微信 code 校验 → URL Scheme → 保存名片夹 ==="
check "微信登录空 code 被 400 拒绝" "$(echo '{"code":""}' > "$TMP/wx_empty.json"; post /api/auth/wechat "" "$TMP/wx_empty.json")" '"code":400'
echo "{\"code\":\"invalid-code-$(date +%s)\"}" > "$TMP/wx_bad.json"
check "微信登录非法 code 被 400 拒绝（真实微信校验）" "$(post /api/auth/wechat "" "$TMP/wx_bad.json")" '"code":400'

SCHEME_RES=$(post "/api/p/$USER_HOME_TOKEN/scheme" "")
check "生成小程序收卡页 URL Scheme" "$SCHEME_RES" '"code":0'
check "Scheme 非模拟标识" "$SCHEME_RES" '"mock":false'
check "Scheme path 指向收卡页" "$SCHEME_RES" '"path":"/pages/receive/index"'
check "Scheme query 携带原 token" "$SCHEME_RES" "\"query\":\"token=$USER_HOME_TOKEN\""
check "不存在名片生成 Scheme 返回 404" "$(post /api/p/not_exist_token/scheme "")" '"code":404'

echo "{\"token\":\"$USER_HOME_TOKEN\"}" > "$TMP/wx_save.json"
WX_SAVE_RES=$(post /api/holder/received "$USER2_TOKEN" "$TMP/wx_save.json")
check "保存他人名片到名片夹" "$WX_SAVE_RES" '"code":0'
check "名片夹归属当前登录用户" "$WX_SAVE_RES" "\"owner_user_id\":$USER2_ID"
WX_RECV_RES=$(get /api/holder/received "$USER2_TOKEN")
check "名片夹列表包含所存名片" "$WX_RECV_RES" "\"source_token\":\"$USER_HOME_TOKEN\""

# 删除当前第二张名片 → 自动回退第一张为当前；且不影响后续下单绑卡
DEL_P2_RES=$(del "/api/profiles/$PROFILE_ID_2" "$USER_TOKEN")
check "删除第二张名片" "$DEL_P2_RES" '"code":0'
MINE_AFTER_DEL=$(get /api/profiles/mine "$USER_TOKEN")
check "删除当前名片后自动回退第一张" "$MINE_AFTER_DEL" "\"profile_id\":$PROFILE_ID"
HP_BACK_RES=$(get "/api/p/$USER_HOME_TOKEN")
check "用户主页缓存失效并回退第一张名片" "$HP_BACK_RES" '"title":"产品经理"'

echo "=== 4. 保存设计 + 自动预检 ==="
cat > "$TMP/design.json" <<'EOF'
{"template_id":1,
 "artwork":{"front":{"bgColor":"#1B2A4A","layers":[
     {"id":"l1","type":"text","x":10,"y":20,"w":40,"h":8,"content":"张三","fontSize":14,"visible":true}]},
   "back":{"bgColor":"#FFFFFF","layers":[
     {"id":"l2","type":"qrcode","x":30,"y":10,"w":25,"h":25,"visible":true},
     {"id":"l3","type":"text","x":10,"y":40,"w":60,"h":6,"content":"扫码查看名片","fontSize":8,"visible":true}]}}}
EOF
DESIGN_RES=$(post /api/designs "$USER_TOKEN" "$TMP/design.json")
check "保存设计" "$DESIGN_RES" '"code":0'
DESIGN_ID=$(jsonget "['data']['design_id']")
echo '{"artwork":{"front":{"layers":[]},"back":{"layers":[]}}}' > "$TMP/precheck.json"
PRECHECK_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/precheck.json")
check "自动预检返回检查项" "$PRECHECK_RES" '"level"'

echo "=== 4.5 碰头 V7：打印网格预检与快照透传 ==="
cat > "$TMP/grid_ok.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait","palette":0,"show_nfc_sticker":false,
 "requirements":{"use":"活动现场交换","budget":"300元以内","paper":"细纹","reference":"简约"},
 "front":[
   {"id":"name","cells":[0,1,2,3],"w":4,"h":1,"direction":"horizontal","size":16,"marker":"plain","text":"林岚蓝","hidden":false},
   {"id":"role","cells":[4,5,6,7],"w":4,"h":1,"direction":"horizontal","size":12,"marker":"plain","text":"活动策划","hidden":false}],
 "back":[
   {"id":"qr","cells":[22,23,26,27,30,31,34,35],"w":2,"h":4,"direction":"horizontal","text":"https://example.com/qr"}]}}
EOF
GRID_OK_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_ok.json")
check "合法竖版网格预检通过" "$GRID_OK_RES" '"网格排版预检通过"'
if echo "$GRID_OK_RES" | grep -q '"level":"error"'; then
  echo "[FAIL] 合法竖版网格不应有 error"; FAIL=$((FAIL+1))
else
  echo "[PASS] 合法竖版网格无 error"; PASS=$((PASS+1))
fi

echo '{"artwork":{"kind":"grid","orientation":"portrait","front":[],"back":[]}}' > "$TMP/grid_empty.json"
check "网格正反面均为空被拦截" "$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_empty.json")" '请至少添加一项名片内容'

cat > "$TMP/grid_overlap.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait",
 "front":[
   {"id":"name","cells":[0,1,2,3],"w":4,"h":1,"direction":"horizontal","size":16,"text":"林岚蓝"},
   {"id":"role","cells":[2,3,4,5],"w":4,"h":1,"direction":"horizontal","size":12,"text":"活动策划"}],
 "back":[]}}
EOF
GRID_OV_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_overlap.json")
check "网格占格冲突被拦截" "$GRID_OV_RES" '"level":"error"'
check "网格占格冲突提示" "$GRID_OV_RES" '占格冲突'

cat > "$TMP/grid_qr_missing.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait",
 "front":[{"id":"name","cells":[0,1,2,3],"w":4,"h":1,"direction":"horizontal","size":16,"text":"林岚蓝"}],
 "back":[{"id":"qr","cells":[22,23,26,27,30,31,34,35],"w":2,"h":4,"direction":"horizontal","text":""}]}}
EOF
check "背面二维码缺图/内容被拦截" "$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_qr_missing.json")" '请上传微信二维码或移除码区'

cat > "$TMP/grid_reserved.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait",
 "front":[{"id":"name","cells":[0,1,2,3],"w":4,"h":1,"direction":"horizontal","size":16,"text":"林岚蓝"}],
 "back":[{"id":"bio","cells":[20,21,22,23],"w":4,"h":1,"direction":"horizontal","size":12,"text":"占用预留区"}]}}
EOF
check "非二维码字段占用卡背预留区被拦截" "$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_reserved.json")" '占用了卡背微信码预留区'

cat > "$TMP/grid_bounds.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait",
 "front":[{"id":"name","cells":[38,39,40,41],"w":4,"h":1,"direction":"horizontal","size":16,"text":"林岚蓝"}],
 "back":[]}}
EOF
GRID_B_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_bounds.json")
check "网格字段越界被拦截" "$GRID_B_RES" '"level":"error"'
check "网格字段越界提示" "$GRID_B_RES" '字段越界'

cat > "$TMP/grid_warn.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"portrait",
 "front":[{"id":"role","cells":[0,1,2,3],"w":4,"h":1,"direction":"horizontal","size":8,"text":"活动策划"}],
 "back":[]}}
EOF
GRID_W_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_warn.json")
check "非姓名字号 <10px 返回 warning" "$GRID_W_RES" '"level":"warning"'
check "小字号网格仍返回通过项" "$GRID_W_RES" '"网格排版预检通过"'

cat > "$TMP/grid_landscape.json" <<'EOF'
{"artwork":{"kind":"grid","orientation":"landscape","palette":2,"show_nfc_sticker":true,
 "requirements":{"use":"行业峰会","budget":"500元以内","paper":"哑光","reference":"横版"},
 "front":[{"id":"name","cells":[0,1,2,3,4,5,6,7,8,9],"w":10,"h":1,"direction":"horizontal","size":18,"marker":"plain","text":"林岚蓝","hidden":false}],
 "back":[{"id":"qr","cells":[21,22,23,24,31,32,33,34],"w":4,"h":2,"direction":"horizontal","text":"https://example.com/qr"}]}}
EOF
GRID_LS_RES=$(post /api/designs/precheck "$USER_TOKEN" "$TMP/grid_landscape.json")
check "合法横版网格预检通过" "$GRID_LS_RES" '"网格排版预检通过"'
if echo "$GRID_LS_RES" | grep -q '"level":"error"'; then
  echo "[FAIL] 合法横版网格不应有 error"; FAIL=$((FAIL+1))
else
  echo "[PASS] 合法横版网格无 error"; PASS=$((PASS+1))
fi

echo '{"template_id":1,"artwork":{"kind":"grid","orientation":"landscape","palette":2,"show_nfc_sticker":true,"requirements":{"use":"行业峰会","budget":"500元以内","paper":"哑光","reference":"横版"},"front":[{"id":"name","cells":[0,1,2,3,4,5,6,7,8,9],"w":10,"h":1,"direction":"horizontal","size":18,"marker":"plain","text":"林岚蓝","hidden":false}],"back":[{"id":"qr","cells":[21,22,23,24,31,32,33,34],"w":4,"h":2,"direction":"horizontal","text":"https://example.com/qr"}]}}' > "$TMP/grid_design.json"
GRID_SAVE_RES=$(post /api/designs "$USER_TOKEN" "$TMP/grid_design.json")
check "保存横版网格设计稿" "$GRID_SAVE_RES" '"code":0'
check "保存设计稿同步返回预检通过" "$GRID_SAVE_RES" '"precheck":[{"level":"ok","item":"grid","message":"网格排版预检通过"}]'
GRID_DESIGN_ID=$(jsonget "['data']['design_id']")
cat > "$TMP/grid_order.json" <<EOF
{"design_id":$GRID_DESIGN_ID,"sku":"standard","qty":1,
 "shipping_address":{"receiver":"林岚蓝","phone":"$PHONE","region":"上海市 浦东新区","detail":"碰头大厦 1 层"}}
EOF
GRID_ORDER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/grid_order.json")
check "网格设计稿下单成功" "$GRID_ORDER_RES" '"code":0'
check "订单快照冻结 orientation=landscape" "$GRID_ORDER_RES" '"orientation":"landscape"'
check "订单快照冻结制卡需求" "$GRID_ORDER_RES" '"行业峰会"'

echo "=== 4.8 商品 SKU 管理与按 SKU 计价（V11）==="
SKU_LIST_RES=$(get "/api/products/skus?category=physical_card")
check "匿名查询实体卡上架 SKU" "$SKU_LIST_RES" '"code":0'
check "实体卡上架 SKU 含 pvc-clear" "$SKU_LIST_RES" '"sku_id":"pvc-clear"'
check "实体卡上架 SKU 含 pvc-frost" "$SKU_LIST_RES" '"sku_id":"pvc-frost"'
check "实体卡上架 SKU 含 metal-core" "$SKU_LIST_RES" '"sku_id":"metal-core"'
if python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));sys.exit(0 if len(d['data'])>=3 else 1)" "$TMP/last.json" 2>/dev/null; then
  echo "[PASS] 实体卡上架 SKU 不少于 3 条种子材质"; PASS=$((PASS+1))
else
  echo "[FAIL] 实体卡上架 SKU 不足 3 条"; FAIL=$((FAIL+1))
fi
ALL_SKU_RES=$(get /api/products/skus)
check "不传 category 返回全部上架 SKU" "$ALL_SKU_RES" '"code":0'
if echo "$ALL_SKU_RES" | grep -qE '"sku_id":"member-(monthly|yearly)"'; then
  echo "[FAIL] 全部上架 SKU 不应包含下架会员套餐"; FAIL=$((FAIL+1))
else
  echo "[PASS] 全部上架 SKU 不含下架会员套餐"; PASS=$((PASS+1))
fi
MEMBER_SKU_RES=$(get "/api/products/skus?category=membership")
check "匿名查询会员上架 SKU" "$MEMBER_SKU_RES" '"code":0'
check "会员上架 SKU 含终生会员 memberForever" "$MEMBER_SKU_RES" '"sku_id":"memberForever"'
check "终生会员单价 0.10 元" "$MEMBER_SKU_RES" '"unit_price":0.10'
check "终生会员虚拟道具 ID（米大师后台道具 member）" "$MEMBER_SKU_RES" '"virtual_product_id":"member"'
check "C 端用户访问后台 SKU 返回 403" "$(get /api/admin/skus "$USER_TOKEN")" '"code":403'

SKU_ID="smoke-$(date +%s)"
cat > "$TMP/sku.json" <<EOF
{"sku_id":"$SKU_ID","name":"冒烟测试卡","category":"physical_card","description":"冒烟专用材质","spec":"0.76mm 测试基材 · NTAG216","unit_price":58.50,"chip_type":"NTAG216","sort":99}
EOF
SKU_CREATE_RES=$(post /api/admin/skus "$ADMIN_TOKEN" "$TMP/sku.json")
check "admin 新增测试 SKU（58.50）" "$SKU_CREATE_RES" '"code":0'
check "新增 SKU 默认上架" "$SKU_CREATE_RES" '"status":"ENABLED"'
check "新增 SKU 单价 58.50" "$SKU_CREATE_RES" '"unit_price":58.50'
SKU_DUP_RES=$(post /api/admin/skus "$ADMIN_TOKEN" "$TMP/sku.json")
check "重复商品 ID 返回 400" "$SKU_DUP_RES" '"code":400'
check "重复商品 ID 提示" "$SKU_DUP_RES" '商品 ID 已存在'
echo '{"unit_price":-1}' > "$TMP/sku_neg.json"
check "负数单价返回 400" "$(put "/api/admin/skus/$SKU_ID" "$ADMIN_TOKEN" "$TMP/sku_neg.json")" '"code":400'

cat > "$TMP/sku_upd.json" <<EOF
{"sku_id":"$SKU_ID","name":"冒烟测试卡","category":"physical_card","description":"冒烟专用材质","spec":"0.76mm 测试基材 · NTAG216","unit_price":66.00,"chip_type":"NTAG216","sort":99}
EOF
SKU_UPD_RES=$(put "/api/admin/skus/$SKU_ID" "$ADMIN_TOKEN" "$TMP/sku_upd.json")
check "admin 修改 SKU 价格为 66.00" "$SKU_UPD_RES" '"code":0'
check "修改后单价 66.00" "$SKU_UPD_RES" '"unit_price":66.00'

# 动态读取当前运费与默认材质单价，兼容后台已修改价格的环境
CFG_NOW=$(get /api/config/public)
FREIGHT_NOW=$(jsonget "['data']['freight']")
BASE_PRICE_NOW=$(jsonget "['data']['cardUnitPrice']")
SKUS_NOW=$(get "/api/products/skus?category=physical_card")
FROST_PRICE_NOW=$(python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(next((x['unit_price'] for x in d['data'] if x['sku_id']=='pvc-frost'),sys.argv[2]))" "$TMP/last.json" "$BASE_PRICE_NOW" 2>/dev/null || echo "$BASE_PRICE_NOW")
EXP_SKU_TOTAL=$(python -c "import sys;from decimal import Decimal;print(Decimal('66.00')*100+Decimal(sys.argv[1]))" "$FREIGHT_NOW")
EXP_FROST_AMOUNT=$(python -c "import sys;from decimal import Decimal;print(Decimal(sys.argv[1])*2)" "$FROST_PRICE_NOW")
EXP_BASE_AMOUNT=$(python -c "import sys;from decimal import Decimal;print(Decimal(sys.argv[1])*2)" "$BASE_PRICE_NOW")

cat > "$TMP/sku_order.json" <<EOF
{"design_id":$DESIGN_ID,"sku":"$SKU_ID","qty":100,
 "shipping_address":{"receiver":"张三","phone":"$PHONE","region":"上海市 浦东新区","detail":"透卡大厦 8 层"}}
EOF
SKU_ORDER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/sku_order.json")
check "按 SKU 下单 qty=100 成功（突破旧 99 上限）" "$SKU_ORDER_RES" '"code":0'
check_num "按 SKU 独立计价 amount=6600.00" "$TMP/last.json" "['data']['amount']" "6600.00"
check_num "按 SKU 计价 total=66*100+运费" "$TMP/last.json" "['data']['total']" "$EXP_SKU_TOTAL"

echo "{\"design_id\":$DESIGN_ID,\"sku\":\"$SKU_ID\",\"qty\":10000}" > "$TMP/sku_qty_over.json"
SKU_QTY_OVER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/sku_qty_over.json")
check "qty=10000 超出上限返回 400" "$SKU_QTY_OVER_RES" '"code":400'
check "数量上限提示 1-9999" "$SKU_QTY_OVER_RES" '数量须在 1-9999 之间'

echo "{\"design_id\":$DESIGN_ID,\"qty\":2}" > "$TMP/sku_default.json"
SKU_DEFAULT_RES=$(post /api/orders "$USER_TOKEN" "$TMP/sku_default.json")
check "未传 sku 默认 pvc-frost" "$SKU_DEFAULT_RES" '"sku":"pvc-frost"'
check_num "默认 SKU 按 pvc-frost 单价*2 计价" "$TMP/last.json" "['data']['amount']" "$EXP_FROST_AMOUNT"

echo "{\"design_id\":$DESIGN_ID,\"sku\":\"member-monthly\",\"qty\":1}" > "$TMP/sku_disabled_order.json"
SKU_DISABLED_ORDER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/sku_disabled_order.json")
check "下架种子 SKU 下单返回 400" "$SKU_DISABLED_ORDER_RES" '"code":400'
check "下架种子 SKU 下单提示" "$SKU_DISABLED_ORDER_RES" '所选商品不存在或已下架'

SKU_DEL_REF_RES=$(del "/api/admin/skus/$SKU_ID" "$ADMIN_TOKEN")
check "已有订单引用的 SKU 删除返回 400" "$SKU_DEL_REF_RES" '"code":400'
check "订单引用删除提示" "$SKU_DEL_REF_RES" '该商品已有订单引用，建议改为下架'

echo '{"status":"DISABLED"}' > "$TMP/sku_disable.json"
SKU_DISABLE_RES=$(put "/api/admin/skus/$SKU_ID" "$ADMIN_TOKEN" "$TMP/sku_disable.json")
check "修改 SKU 为 DISABLED" "$SKU_DISABLE_RES" '"status":"DISABLED"'
SKU_LIST_AFTER=$(get "/api/products/skus?category=physical_card")
if echo "$SKU_LIST_AFTER" | grep -qF "\"sku_id\":\"$SKU_ID\""; then
  echo "[FAIL] 下架后 C 端列表不再返回该 SKU"; FAIL=$((FAIL+1))
else
  echo "[PASS] 下架后 C 端列表不再返回该 SKU"; PASS=$((PASS+1))
fi
if python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));sys.exit(0 if len(d['data'])>=3 else 1)" "$TMP/last.json" 2>/dev/null; then
  echo "[PASS] 下架后实体卡上架 SKU 仍不少于 3 条"; PASS=$((PASS+1))
else
  echo "[FAIL] 下架后实体卡上架 SKU 不足 3 条"; FAIL=$((FAIL+1))
fi
SKU_ADMIN_LIST=$(get /api/admin/skus "$ADMIN_TOKEN")
check "后台列表仍含已下架 SKU" "$SKU_ADMIN_LIST" "\"sku_id\":\"$SKU_ID\""
check "后台列表可见 DISABLED 状态" "$SKU_ADMIN_LIST" '"status":"DISABLED"'
check "改为下架后下单返回 400" "$(post /api/orders "$USER_TOKEN" "$TMP/sku_order.json")" '所选商品不存在或已下架'

TMP_DEL_SKU="smoke-del-$(date +%s)"
echo "{\"sku_id\":\"$TMP_DEL_SKU\",\"name\":\"待删测试卡\",\"category\":\"virtual_goods\",\"unit_price\":1.00}" > "$TMP/sku_tmp.json"
post /api/admin/skus "$ADMIN_TOKEN" "$TMP/sku_tmp.json" > /dev/null
check "无订单引用 SKU 可删除" "$(del "/api/admin/skus/$TMP_DEL_SKU" "$ADMIN_TOKEN")" '"code":0'
check "删除不存在 SKU 返回 404" "$(del "/api/admin/skus/$TMP_DEL_SKU" "$ADMIN_TOKEN")" '"code":404'
SKU_AUDITS_RES=$(get /api/admin/audits "$ADMIN_TOKEN")
check "SKU 新增写审计日志" "$SKU_AUDITS_RES" '"sku.create"'
check "SKU 修改写审计日志" "$SKU_AUDITS_RES" '"sku.update"'
check "SKU 删除写审计日志" "$SKU_AUDITS_RES" '"sku.delete"'

echo "=== 5. 下单 + 模拟支付 ==="
cat > "$TMP/order.json" <<EOF
{"design_id":$DESIGN_ID,"sku":"standard","qty":2,
 "shipping_address":{"receiver":"张三","phone":"$PHONE","region":"上海市 浦东新区","detail":"透卡大厦 8 层"}}
EOF
ORDER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/order.json")
check "下单（旧 standard 回退全局单价）" "$ORDER_RES" '"code":0'
check_num "standard 订单按全局 cardUnitPrice*2 计价" "$TMP/last.json" "['data']['amount']" "$EXP_BASE_AMOUNT"
ORDER_ID=$(jsonget "['data']['order_id']")
PAY_RES=$(post "/api/orders/$ORDER_ID/mock-pay" "$USER_TOKEN")
check "模拟支付 → 待审核" "$PAY_RES" '"fulfillment_status":"待审核"'

echo "=== 6. 我的卡片 → 出厂自动绑定（ADR-008）→ 落地页数据 ==="
CARDS_RES=$(get /api/cards/mine "$USER_TOKEN")
check "我的卡片" "$CARDS_RES" '"code":0'
CARD_ID=$(jsonget "['data'][0]['card_id']")
TOKEN=$(jsonget "['data'][0]['public_token']")
# ADR-008：mock-pay 创建实体卡时自动绑定默认名片并置 active
check "新卡出厂即为 active" "$CARDS_RES" '"activation_status":"active"'
# activate 接口保留但幂等：已 active 返回成功
ACT_RES=$(post "/api/cards/$CARD_ID/activate" "$USER_TOKEN")
check "activate 幂等（已 active 返回成功）" "$ACT_RES" '"activation_status":"active"'
P_RES=$(get "/api/p/$TOKEN")
check "落地页数据 cardStatus=ACTIVE" "$P_RES" '"cardStatus":"ACTIVE"'
check "落地页含 displayName" "$P_RES" '"displayName":"张三"'
check "落地页含 themeToken" "$P_RES" '"themeToken"'
# private 联系方式不下发
if echo "$P_RES" | grep -q "zhangsan@secret.com"; then
  echo "[FAIL] private 字段过滤"; FAIL=$((FAIL+1))
else
  echo "[PASS] private 字段过滤"; PASS=$((PASS+1))
fi
echo '{"action":"view"}' > "$TMP/evt.json"
EVT_RES=$(post "/api/p/$TOKEN/events" "" "$TMP/evt.json")
check "触碰埋点" "$EVT_RES" '"code":0'

echo "=== 7. 公开配置（ADR-005）==="
CFG_RES=$(get /api/config/public)
check_num "公开配置 cardUnitPrice 与下单读取一致" "$TMP/last.json" "['data']['cardUnitPrice']" "$BASE_PRICE_NOW"
check_num "公开配置 freight 与下单读取一致" "$TMP/last.json" "['data']['freight']" "$FREIGHT_NOW"
check "公开配置 videoEnabled=true（ADR-006 修订）" "$CFG_RES" '"videoEnabled":true'

echo "=== 8. 管理后台：仪表盘 → 审核 → 写卡任务 → 发货 ==="
DASH_RES=$(get /api/admin/dashboard "$ADMIN_TOKEN")
check "仪表盘" "$DASH_RES" '"today_orders"'
echo '{"approve":true}' > "$TMP/approve.json"
AUDIT_RES=$(post "/api/admin/orders/$ORDER_ID/audit" "$ADMIN_TOKEN" "$TMP/approve.json")
check "订单审核通过 → 制作中" "$AUDIT_RES" '"fulfillment_status":"制作中"'
TASKS_RES=$(get /api/admin/write-tasks "$ADMIN_TOKEN")
check "写卡任务列表" "$TASKS_RES" '"status":"待写入"'
TASK_ID=$(jsonget "['data']['list'][0]['task_id']")
COMPLETE_RES=$(post "/api/admin/write-tasks/$TASK_ID/complete" "$ADMIN_TOKEN")
check "标记写入完成" "$COMPLETE_RES" '"status":"已写入"'
echo '{"result":"通过","remark":"读写一致"}' > "$TMP/verify.json"
VERIFY_RES=$(post "/api/admin/write-tasks/$TASK_ID/verify" "$ADMIN_TOKEN" "$TMP/verify.json")
check "录入校验结果" "$VERIFY_RES" '"status":"校验通过"'
echo '{"logistics_no":"SF1234567890"}' > "$TMP/ship.json"
SHIP_RES=$(post "/api/admin/orders/$ORDER_ID/ship" "$ADMIN_TOKEN" "$TMP/ship.json")
check "发货回填" "$SHIP_RES" '"fulfillment_status":"已发货"'
AUDITS_RES=$(get /api/admin/audits "$ADMIN_TOKEN")
check "审计日志" "$AUDITS_RES" '"order.ship"'

echo "=== 9. 我的模板（V9 card_template）==="
cat > "$TMP/tpl.json" <<'EOF'
{"name":"烟雾测试模板","layout_preset":"asymmetric","layout_mode":"free","theme_key":"spectrum",
 "surface_config":{"style":"frosted","strength":65,"color":"#245778"},
 "avatar_config":{"visible":true,"position":"br"},
 "layout_items":[{"id":"name","field":"name","x":10,"y":20,"w":80,"size":32,"hidden":false},
                 {"id":"role","field":"role","x":10,"y":40,"w":80,"size":16,"hidden":false}],
 "show_prefixes":true}
EOF
TPL_SAVE_RES=$(post /api/card-templates "$USER_TOKEN" "$TMP/tpl.json")
check "保存模板" "$TPL_SAVE_RES" '"name":"烟雾测试模板"'
TPL_ID=$(jsonget "['data']['id']")
check "模板空名称被 400 拒绝" "$(echo '{"name":"  ","layout_items":[]}' > "$TMP/tpl_bad.json"; post /api/card-templates "$USER_TOKEN" "$TMP/tpl_bad.json")" '"code":400'
TPL_LIST_RES=$(get /api/card-templates "$USER_TOKEN")
TPL_COUNT=$(python -c "import sys,json;d=json.load(open(sys.argv[1],encoding='utf-8'));print(len(d['data']))" "$TMP/last.json" 2>/dev/null || echo 0)
check "列表查询共 1 个模板" "$TPL_COUNT" "1"
check "列表查询返回已存模板 id" "$TPL_LIST_RES" "\"id\":\"$TPL_ID\""
check "他人不能删除我的模板" "$(del "/api/card-templates/$TPL_ID" "$USER2_TOKEN")" '"code":404'
TPL_DEL_RES=$(del "/api/card-templates/$TPL_ID" "$USER_TOKEN")
check "删除模板" "$TPL_DEL_RES" '"code":0'

echo "=== 10. 微信小程序虚拟支付（V12 米大师 2.0）==="
cat > "$TMP/vp_hmac_check.py" <<'PY'
import hashlib, hmac, json, sys

mode = sys.argv[1]
if mode == "vector":
    sign_data = '{"offerId":"1234567890","buyQuantity":1,"env":1,"currencyType":"CNY","productId":"memberForever","goodsPrice":10,"outTradeNo":"VP20261216120000123456","attach":"1"}'
    keys = list(json.loads(sign_data).keys())
    assert keys == ["offerId", "buyQuantity", "env", "currencyType", "productId", "goodsPrice", "outTradeNo", "attach"], keys
    app_key = "sandbox-app-key-0123456789abcdef"
    # 含 + / = 的原始 UTF-8 session_key，验证不做 Base64 解码
    session_key = "dGVzdC1zZXNzaW9uLWtleSthYmMvPT0="
    pay_sig = hmac.new(app_key.encode("utf-8"), ("requestVirtualPayment&" + sign_data).encode("utf-8"), hashlib.sha256).hexdigest()
    sig = hmac.new(session_key.encode("utf-8"), sign_data.encode("utf-8"), hashlib.sha256).hexdigest()
    assert pay_sig == "ae7fcbbb546db9844d493aa39a848573c4ec3deff8a16c5766770b050d915b96", pay_sig
    assert sig == "620e7e6382cff7180eac696d6a0c2d4cea335fba14c1dd464acea29af43e6ec2", sig
    print("ok")
elif mode == "server":
    resp_file, app_key, session_key = sys.argv[2], sys.argv[3], sys.argv[4]
    data = json.load(open(resp_file, encoding="utf-8"))["data"]
    sign_data = data["sign_data"]
    keys = list(json.loads(sign_data).keys())
    assert keys == ["offerId", "buyQuantity", "env", "currencyType", "productId", "goodsPrice", "outTradeNo", "attach"], keys
    pay_sig = hmac.new(app_key.encode("utf-8"), ("requestVirtualPayment&" + sign_data).encode("utf-8"), hashlib.sha256).hexdigest()
    sig = hmac.new(session_key.encode("utf-8"), sign_data.encode("utf-8"), hashlib.sha256).hexdigest()
    assert data["pay_sig"] == pay_sig, (data["pay_sig"], pay_sig)
    assert data["signature"] == sig, (data["signature"], sig)
    assert data["mode"] == "short_series_goods", data["mode"]
    print("ok")
PY
if python "$TMP/vp_hmac_check.py" vector > /dev/null 2>&1; then
  echo "[PASS] 双签名算法固定测试向量（Python hmac 比对 paySig / signature）"; PASS=$((PASS+1))
else
  echo "[FAIL] 双签名算法固定测试向量"; FAIL=$((FAIL+1))
fi

check "未登录 prepare 返回 401" "$(echo '{"sku_id":"memberForever","code":"x"}' > "$TMP/vp_prep.json"; post /api/pay/virtual/prepare "" "$TMP/vp_prep.json")" '"code":401'
check "未登录 query 返回 401" "$(echo '{"out_trade_no":"VP1"}' > "$TMP/vp_q.json"; post /api/pay/virtual/query "" "$TMP/vp_q.json")" '"code":401'
check "未登录 orders 返回 401" "$(get /api/pay/virtual/orders)" '"code":401'
check "prepare 空 code 返回 400" "$(echo '{"sku_id":"memberForever","code":""}' > "$TMP/vp_empty.json"; post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_empty.json")" '"code":400'
check "prepare 下架会员 SKU 返回 400" "$(echo '{"sku_id":"member-monthly","code":"x"}' > "$TMP/vp_disabled.json"; post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_disabled.json")" '"code":400'
check "prepare 实体卡 SKU 返回 400" "$(echo '{"sku_id":"pvc-frost","code":"x"}' > "$TMP/vp_physical.json"; post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_physical.json")" '"code":400'
check "prepare 不存在 SKU 返回 400" "$(echo '{"sku_id":"not_exist_sku","code":"x"}' > "$TMP/vp_nosku.json"; post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_nosku.json")" '"code":400'
check "query 不存在单号返回 404" "$(echo '{"out_trade_no":"VP99999999999999999999"}' > "$TMP/vp_404.json"; post /api/pay/virtual/query "$USER_TOKEN" "$TMP/vp_404.json")" '"code":404'
check "虚拟支付订单列表为空" "$(get /api/pay/virtual/orders "$USER_TOKEN")" '"data":[]'
ME_VP_RES=$(get /api/users/me "$USER_TOKEN")
check "users/me 默认 is_member=false" "$ME_VP_RES" '"is_member":false'
check "users/me 默认 member_type=null" "$ME_VP_RES" '"member_type":null'

if [ -n "${VP_E2E_CODE:-}" ]; then
  echo "{\"sku_id\":\"memberForever\",\"code\":\"$VP_E2E_CODE\"}" > "$TMP/vp_e2e.json"
  VP_PREP_RES=$(post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_e2e.json")
  check "全链路 prepare 下单成功" "$VP_PREP_RES" '"code":0'
  if [ -n "${VP_EXPECT_APP_KEY:-}" ] && [ -n "${VP_EXPECT_SESSION_KEY:-}" ]; then
    if python "$TMP/vp_hmac_check.py" server "$TMP/last.json" "$VP_EXPECT_APP_KEY" "$VP_EXPECT_SESSION_KEY" > /dev/null 2>&1; then
      echo "[PASS] 服务端输出 pay_sig / signature 与 Python hmac 一致"; PASS=$((PASS+1))
    else
      echo "[FAIL] 服务端输出 pay_sig / signature 与 Python hmac 不一致"; FAIL=$((FAIL+1))
    fi
  fi
  VP_OUT_TRADE_NO=$(jsonget "['data']['out_trade_no']")
  VP_ORDERS_RES=$(get /api/pay/virtual/orders "$USER_TOKEN")
  check "虚拟支付订单列表包含新订单" "$VP_ORDERS_RES" "\"out_trade_no\":\"$VP_OUT_TRADE_NO\""
  check "他人查询该订单返回 404" "$(echo "{\"out_trade_no\":\"$VP_OUT_TRADE_NO\"}" > "$TMP/vp_other.json"; post /api/pay/virtual/query "$USER2_TOKEN" "$TMP/vp_other.json")" '"code":404'

  if [ "${VP_E2E_NOTIFY:-}" = "1" ]; then
    cat > "$TMP/vp_push.xml" <<EOF
<xml><Event><![CDATA[xpay_goods_deliver_notify]]></Event><OutTradeNo><![CDATA[$VP_OUT_TRADE_NO]]></OutTradeNo></xml>
EOF
    VP_PUSH_RES=$(curl -s -X POST "$BASE/api/pay/virtual/notify" -H 'Content-Type: application/xml' --data-binary @"$TMP/vp_push.xml")
    check "匿名 XML 发货推送返回成功" "$VP_PUSH_RES" '<xml><ErrCode>0</ErrCode><ErrMsg>success</ErrMsg></xml>'
    ME_PAID_RES=$(get /api/users/me "$USER_TOKEN")
    check "发货后 users/me is_member=true" "$ME_PAID_RES" '"is_member":true'
    check "发货后 users/me member_type=forever" "$ME_PAID_RES" '"member_type":"forever"'
    check "发货后 users/me member_expire_at=null" "$ME_PAID_RES" '"member_expire_at":null'
    VP_PUSH_AGAIN=$(curl -s -X POST "$BASE/api/pay/virtual/notify" -H 'Content-Type: application/xml' --data-binary @"$TMP/vp_push.xml")
    check "重复 XML 推送幂等成功" "$VP_PUSH_AGAIN" '<ErrCode>0</ErrCode>'
    echo "{\"event\":\"XPAY_GOODS_DELIVER_NOTIFY\",\"out_trade_no\":\"$VP_OUT_TRADE_NO\"}" > "$TMP/vp_push.json"
    VP_JSON_PUSH=$(curl -s -X POST "$BASE/api/pay/virtual/notify" -H 'Content-Type: application/json' --data-binary @"$TMP/vp_push.json")
    check "JSON 推送（小写蛇形字段）幂等成功" "$VP_JSON_PUSH" '{"ErrCode":0,"ErrMsg":"success"}'
    VP_QUERY_RES=$(post /api/pay/virtual/query "$USER_TOKEN" "$TMP/vp_other.json")
    check "query 已发货订单直接返回 DELIVERED" "$VP_QUERY_RES" '"status":"DELIVERED"'
    check "query 返回 paid=true" "$VP_QUERY_RES" '"paid":true'
    check "query 返回 is_member=true" "$VP_QUERY_RES" '"is_member":true'
    VP_BAD_PUSH=$(curl -s -X POST "$BASE/api/pay/virtual/notify" -H 'Content-Type: application/xml' --data-binary '<xml><Event>xpay_goods_deliver_notify</Event></xml>')
    check "缺少 OutTradeNo 推送返回非 0 ErrCode" "$VP_BAD_PUSH" '<ErrCode>-1</ErrCode>'
    VP_AUDITS=$(get /api/admin/audits "$ADMIN_TOKEN")
    check "发货写审计日志 virtual_pay.deliver" "$VP_AUDITS" '"virtual_pay.deliver"'
  fi
else
  VP_NONEMPTY_RES=$(echo '{"sku_id":"memberForever","code":"smoke-invalid-code"}' > "$TMP/vp_nonempty.json"; post /api/pay/virtual/prepare "$USER_TOKEN" "$TMP/vp_nonempty.json")
  if echo "$VP_NONEMPTY_RES" | grep -qF '"code":500' && echo "$VP_NONEMPTY_RES" | grep -qF '虚拟支付未配置'; then
    echo "[PASS] 未配置虚拟支付密钥时 prepare 返回 500 虚拟支付未配置"; PASS=$((PASS+1))
  elif echo "$VP_NONEMPTY_RES" | grep -qF '"code":400'; then
    echo "[PASS] 已配置密钥时非法 code 被 400 拒绝"; PASS=$((PASS+1))
  else
    echo "[FAIL] prepare 非空 code 响应异常: $VP_NONEMPTY_RES"; FAIL=$((FAIL+1))
  fi
fi

echo ""
echo "==================================="
echo "冒烟结果：PASS=$PASS FAIL=$FAIL"
echo "==================================="
[ "$FAIL" -eq 0 ]
