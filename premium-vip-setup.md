# VIP招待制度（Web版・検証用）
先に premium-membership.sql を適用する。pgcrypto が extensions スキーマにあることを確認する。次に premium-vip.sql を適用する。
管理者のみ SQL Editor で発行する。例（1回限り、7日間有効）:
```sql
with secret as materialized (select encode(extensions.gen_random_bytes(32),'hex') as code),
created as (insert into public.delivery_vip_invites(code_hash,expires_at,max_uses)
select extensions.digest(code,'sha256'),now()+interval '7 days',1 from secret returning code_hash)
select code from secret cross join created;
```
コードは秘密として扱い、公開リポジトリに貼らない。期限は引換期限であり、付与済みVIPの期限ではない。発行済みコードの停止は管理者が revoked を true にする。既存VIP権限は停止しない。
公開前に未認証拒否、無効コード、期限切れ、同時引換、別アカウントの権限変更拒否を実DBで検証する。iOSの課金権限にはこのRPCを直接使用しない。