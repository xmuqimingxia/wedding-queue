# 相聚有号 · GitHub Pages 版

代码仓库：`xmuqimingxia/wedding-queue`。

网页托管在 GitHub Pages，记录保存在 Supabase PostgreSQL。来宾无需登录；后台通过 Supabase 管理邮箱与密码登录。原 Sites 的管理密码不适用于此版本。

## 部署

1. 根目录的 `index.html` 和 `admin.html` 是完整发布文件；源代码位于 `site/`，数据库结构位于 `database/`。请勿上传旧项目的 `.dev.vars`、数据库文件或管理密码。
2. 新建或选择 Supabase 项目，在 SQL Editor 执行 `database/001_queue.sql`，仅首次执行。
3. 在 Supabase Authentication 创建管理用户（邮箱和密码），记录用户 UUID。在 SQL Editor 执行以下语句，将占位符替换为该用户 UUID：

   ```sql
   insert into queue_private.admins(user_id) values ('管理用户的 UUID');
   ```

   不提供来宾注册账号功能。只有被加入 `queue_private.admins` 的用户才能看登记表。可关闭 Supabase 的公开用户注册。

4. 公开连接配置位于 `site/assets/config.js`，使用可公开的 `sb_publishable_...` 密钥。**不要放入 service_role、sb_secret 密钥或管理密码。**
5. 仓库 Settings → Pages → Source 选 **Deploy from a branch**，分支为 **main**，目录为 **/(root)**，保存。
6. 后台位于网站下的 `admin.html`；二维码在后台本地生成，不调用第三方图片服务。以 Pages 实际返回的网址为准。

## 重置名单

管理员点击“备份并重置”后，网页先发起当前全部名单的 CSV 下载。确认备份已保存，勾选确认框，再输入“清空并重置”才能执行。重置将永久删除全部登记记录，下一位来宾从 001 开始，旧号码和截图失效。请在新一轮登记前操作，并告知来宾重新取号。

后端 `database/002_reset.sql` 只安装重置接口，不自动清空名单。接口仅允许白名单中的管理员调用；在事务和表锁内校验备份名单与当前名单一致，出现新来宾时拒绝清空并要求重新备份，然后原子清空并重启序列。来宾页面每 30 秒及重新激活页面时核验旧号码是否已失效。

## 数据保存

数据库在事务内分配号码；同一随机浏览器键重复提交返回原记录，重名可分别取号。来宾仅能用随机键取回自己的号码，不能列出登记表。管理员可查看、搜索、导出 CSV。

浏览器清理数据、更换浏览器或设备会被视为新来宾；请来宾截图。匿名入口不验证真人身份。

旧 Sites 的数据不会自动复制。本目录不包含旧数据库数据，也不会修改旧网站。若已有真实来宾记录，需要先导出并迁移数据和序列起点，再切换二维码；不同域名无法读取旧域名浏览器的随机键。

## 本地检查

执行 `npm ci`、`npm test`。测试使用内存 PostgreSQL，不接触线上数据。
修改后运行 `node scripts/build-web-upload.mjs`，将 `outputs/github-upload/` 的两个 HTML 文件更新到仓库根目录。`node scripts/check-upload.mjs` 可检查发布文件。`node scripts/check-live-api.mjs` 只读检查线上匿名权限，不写入来宾记录。

也可运行 `npm run build` 构建常规多文件版到 `dist/`，该版本后台路径为 `admin/`。构建默认使用 `site/assets/config.js`；可用环境变量 `SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY` 覆盖。配置缺失时不会在浏览器本地生成假号码。

参考：[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)、[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)、[公开 API key](https://supabase.com/docs/guides/api/api-keys)。
