-- 米大师后台道具 ID 调整为 member（新主体后台配置为 member，原 memberForever 与后台不一致导致 wx.requestVirtualPayment 报 -15010 道具未发布）
-- 仅改发给微信的 virtual_product_id；发货仍按 sku_id=memberForever 判定（VirtualPayService.grantMembership）
UPDATE product_sku
SET virtual_product_id = 'member'
WHERE sku_id = 'memberForever'
  AND virtual_product_id = 'memberForever';
