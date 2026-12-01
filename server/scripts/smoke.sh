#!/usr/bin/env bash
# 透 TOU 后端冒烟脚本：admin 登录 → 用户验证码登录 → 密码注册/登录（ADR-010）→
# 创建名片 → 激活拿 token → /api/p/{token} → 公开配置 → 保存设计 → 下单 →
# mock-pay → admin 审核 → 写卡任务 → 发货回填
# 用法：bash scripts/smoke.sh [base_url]   （默认 http://localhost:8080）
# 注意（Windows Git Bash）：
#   1. curl 内联中文参数会被转码 → 含中文的请求体一律写临时文件 --data-binary
#   2. Python stdin 默认 GBK → JSON 提取一律读响应落盘文件（UTF-8）
set -euo pipefail

BASE="${1:-http://localhost:8080}"
PASS=0
FAIL=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# 每次运行使用独立手机号，避免验证码频控干扰
PHONE="138$(date +%s | tail -c 9)"

# 断言辅助：检查响应中包含期望片段
check() {
  local name="$1"; local haystack="$2"; local needle="$3"
  if echo "$haystack" | grep -q "$needle"; then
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

echo "=== 0. 健康检查 ==="
for i in $(seq 1 30); do
  if curl -sf "$BASE/api/config/public" > /dev/null 2>&1; then break; fi
  sleep 2
done

echo "=== 1. admin 登录 ==="
echo '{"username":"admin","password":"admin123"}' > "$TMP/admin.json"
ADMIN_RES=$(post /api/admin/auth/login "" "$TMP/admin.json")
check "admin 登录" "$ADMIN_RES" '"code":0'
ADMIN_TOKEN=$(jsonget "['data']['token']")

echo "=== 2. 用户验证码登录（dev 固定 123456，手机号 $PHONE）==="
echo "{\"phone\":\"$PHONE\"}" > "$TMP/sms.json"
SMS_RES=$(post /api/auth/sms-code "" "$TMP/sms.json")
check "发送验证码" "$SMS_RES" '"code":0'
echo "{\"phone\":\"$PHONE\",\"code\":\"123456\"}" > "$TMP/login.json"
LOGIN_RES=$(post /api/auth/login "" "$TMP/login.json")
check "验证码登录" "$LOGIN_RES" '"code":0'
USER_TOKEN=$(jsonget "['data']['token']")

echo "=== 2.5 密码注册/登录（手机号/邮箱，ADR-010）==="
REG_EMAIL="smoke$(date +%s)@tou.dev"
echo "{\"account\":\"$REG_EMAIL\",\"password\":\"pass123456\"}" > "$TMP/reg.json"
REG_RES=$(post /api/auth/register "" "$TMP/reg.json")
check "邮箱注册（注册即登录）" "$REG_RES" '"code":0'
check "注册返回 email 字段" "$REG_RES" "\"email\":\"$REG_EMAIL\""
PWD_RES=$(post /api/auth/login-password "" "$TMP/reg.json")
check "邮箱密码登录" "$PWD_RES" '"code":0'
echo '{"account":"smoke@tou.dev","password":"wrong-pass"}' > "$TMP/bad.json"
BAD_RES=$(post /api/auth/login-password "" "$TMP/bad.json")
check "密码错误被拒绝" "$BAD_RES" '"code":400'
DUP_RES=$(post /api/auth/register "" "$TMP/reg.json")
check "重复注册被拒绝" "$DUP_RES" '"code":400'
REG_PHONE="137$(date +%s | tail -c 9)"
echo "{\"account\":\"$REG_PHONE\",\"password\":\"pass123456\"}" > "$TMP/regp.json"
REGP_RES=$(post /api/auth/register "" "$TMP/regp.json")
check "手机号密码注册" "$REGP_RES" '"code":0'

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

echo "=== 5. 下单 + 模拟支付 ==="
cat > "$TMP/order.json" <<EOF
{"design_id":$DESIGN_ID,"sku":"standard","qty":2,
 "shipping_address":{"receiver":"张三","phone":"$PHONE","region":"上海市 浦东新区","detail":"透卡大厦 8 层"}}
EOF
ORDER_RES=$(post /api/orders "$USER_TOKEN" "$TMP/order.json")
check "下单（服务端计价 39*2=78）" "$ORDER_RES" '"amount":78.0'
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
check "公开配置 cardUnitPrice" "$CFG_RES" '"cardUnitPrice":"39.00"'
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

echo ""
echo "==================================="
echo "冒烟结果：PASS=$PASS FAIL=$FAIL"
echo "==================================="
[ "$FAIL" -eq 0 ]
