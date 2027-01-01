# WindowIn-community plugins

> [!IMPORTANT]
> **You don't need to send your plugin here.** Keep it in your own GitHub
> repository and give the repository the **`windowin-plugin`** topic, and cut a
> release with a `<id>-<version>.zip` asset. WindowIn's plugin market lists it
> within the hour, under your name. This repository holds only the plugins
> WindowIn-community's maintainers look after (and the catalog they publish);
> a pull request that adds a new plugin from outside is closed.
>
> **插件不用提交到这个仓库。** 放在你自己的 GitHub 仓库里，给仓库打上
> **`windowin-plugin`** 这个 topic，再发一个带 `<id>-<version>.zip` 资产的 Release，
> 最多一小时内 WindowIn 的插件市场就会列出它，署你自己的名字。这个仓库只放
> WindowIn-community 维护者照看的插件（和目录），从外部新增插件的 PR 会被关闭。

WindowIn 的插件市场读这里的两份文件：

| 文件 | 分支 | 谁维护 | 说明 |
| --- | --- | --- | --- |
| `registry.json` | `main` | 人工 | 维护者收录的插件（`community: false`），官方取数后端插件就在这里 |
| `tagged.json` | `dist` | 自动 | GitHub topic `windowin-plugin` 自动发现（`community: true`），`tagged.yml` 每小时重建 |

## Plugins

| Plugin | id | 仓库 | 能力 |
| --- | --- | --- | --- |
| WinDouYin.Douyin（官方取数后端插件） | `win.douyin.backend` | [`WindowIn-community/windouyin`](https://github.com/WindowIn-community/windouyin)（私有） | `login` `resources` `nav` |

## Use

在 WindowIn 里：向导「安装内容插件」页（或设置里重新打开安装页）→ **插件市场** → 点「安装/更新」。
装好立即生效，不用重启。

命令行 / 手动安装也可以（`plugin.json`、插件文件夹或 `.zip` 插件包）：

```powershell
$env:WINDOWIN_PLUGIN_DIRS = "C:\path\to\my-plugin"   # 临时用某个目录里的插件，不写用户插件目录
```

官方插件在私有仓：安装时需要 GitHub 令牌（`WINDOWIN_GITHUB_TOKEN` 或 `GITHUB_TOKEN`），
宿主会带令牌走条目的 `apiUrl` 下载（匿名直链对私有仓会 404）。

## Writing a package

一枚插件是一个目录（`packages/<id>/`，或者自己仓库的根目录）：

```
<id>/
├─ plugin.json          # 清单：宿主只认这一份声明
├─ <Assembly>.dll       # 入口程序集（plugin.json 的 assembly）
└─ …                    # 它的私有依赖（如 WindowIn.Core.dll、QRCoder.dll）
```

`plugin.json`：

```json
{
  "id": "win.example.backend",
  "kind": "douyin-backend",
  "name": "Example",
  "version": "1.0.0",
  "author": "someone",
  "description": "一句话介绍。",
  "assembly": "Example.Backend.dll",
  "entryType": "Example.BackendPlugin",
  "icon": "icon.png",
  "capabilities": ["login", "resources"],
  "contract": 1
}
```

- `id`：小写字母/数字/`._-`，2~64 字符；必须与插件 `DouyinPluginInfo.Id` 一致，也等于 `packages/<id>/` 的目录名；
- `kind`：目前只认 `douyin-backend`；
- `assembly`：只能是插件目录里的 `.dll` 文件名（不许带路径分隔符）；
- `entryType`：程序集里一个 `public`、可无参构造、实现 `WindowIn.Contracts.IDouyinPlugin` 的类型；
- 可选：`icon`（目录里的图片相对路径或 `https://` 地址）、`capabilities`（能力标签）、`contract`（`DouyinPluginContract.Version`，缺省按 1）。

发版：把插件目录打成 `<id>-<version>.zip`（解压后是 `plugin.json` + 入口程序集 + 依赖），
挂到 GitHub Release 资产上。宿主安装时会校 `sha256`、校 manifest 的 id/版本与目录条目一致，
再交给 `PluginHost.InstallAndSwitchAsync` 装入 `%LOCALAPPDATA%\WindowIn\plugins\<id>\`。

## Write your own

Keep it in your own repository and give it the **`windowin-plugin`** topic on GitHub
([A plugin from your own repository](#a-plugin-from-your-own-repository)); it doesn't need to come here.

1. 公开 GitHub 仓库根目录放 `plugin.json`，仓库打 `windowin-plugin` topic；
2. 发 Release，资产命名 `<id>-<version>.zip`（解压后是 `plugin.json` + 入口程序集 + 私有依赖）；
3. 等 `tagged.yml` 跑一轮（每小时一次），插件就出现在 WindowIn 的插件市场里。

`scripts/tagged.mjs` 读的是：仓库根目录的 `plugin.json` + 最新 Release 里 `<id>-<version>.zip`
（没有就取第一个 `.zip`）资产；`sha256` 取 GitHub 给的 asset digest，`apiUrl` 取 asset API 地址。

## Checking a package

```sh
node scripts/check.mjs [<id>]   # 校验 registry.json 与 packages/*/plugin.json（不联网）
node --test scripts/            # 校验脚本自己的测试
```

本地试用插件（不改用户插件目录）：

```powershell
$env:WINDOWIN_PLUGIN_DIRS = "<插件目录>"     # 宿主优先从这儿找插件
$env:WINDOWIN_PLUGIN_CATALOG = "<目录 JSON 地址>"  # 换一个插件市场目录，或 off 不联网
```

## License

MIT

## The market

`registry.json` 是 WindowIn 插件市场人工收录的列表（`community: false`）；`dist` 分支的
`tagged.json` 是自动发现列表（`community: true`）。宿主 `WindowIn.Plugin/PluginCatalog.cs` 依次读：

1. `https://raw.githubusercontent.com/WindowIn-community/WindowIn-plugin/main/registry.json`
2. `https://raw.githubusercontent.com/WindowIn-community/WindowIn-plugin/dist/tagged.json`（`generated` 超过 48 小时视为过期）
3. 国内镜像 `https://cdn.jsdelivr.net/gh/WindowIn-community/WindowIn-plugin@main/registry.json` / `@dist/tagged.json`
4. 环境变量 `WINDOWIN_PLUGIN_CATALOG`：一个目录 JSON 地址（放最前）或 `off`（不联网）

两份文件同一个外形：`{ "version": 1, "generated": "...", "plugins": [entry...] }`，一条 entry：

```json
{
  "id": "win.douyin.backend",
  "name": "WinDouYin",
  "author": "ReZe20",
  "kind": "douyin-backend",
  "version": "1.0.0",
  "repo": "WindowIn-community/windouyin",
  "asset": "win.douyin.backend-1.0.0.zip",
  "url": "https://github.com/WindowIn-community/windouyin/releases/download/v1.0.0/win.douyin.backend-1.0.0.zip",
  "apiUrl": "https://api.github.com/repos/WindowIn-community/windouyin/releases/assets/982969982",
  "sha256": "43858b6e7a34993e7edc4807f11341887c4f6b270fef38954e56253b854c6740",
  "size": 733119,
  "contract": 1,
  "capabilities": ["login", "resources", "nav"],
  "icon": "",
  "summary": { "zh": "…", "en": "…" },
  "stars": 0,
  "community": false
}
```

宿主只接受 `url` 为 `https://github.com/<owner>/<repo>/releases/download/...` 且 `<owner>/<repo>` 与
`repo` 一致的下载地址；`apiUrl`（可选）必须是同一 repo 的资产 API 地址；`sha256` 有值时下载后校验；
`contract` 与当前宿主的 `DouyinPluginContract.Version` 不同的条目会被直接过滤掉。

### A plugin from your own repository

`packages/` 和 `registry.json` 只放 WindowIn-community 维护者照看的插件：这里收录的插件由本仓以
自己的名义分发，所以作者自己仓库里的插件永远不会进这里，从外部新增插件的 PR 会被关闭。
`scripts/check.mjs` 会查 registry 与 `packages/` 是否一致，`pr.yml` 的 `ours-only` job 会把非
owner/member/collaborator 新增的 `packages/*/plugin.json` 判失败。

第三方插件自己列自己：公开仓库 + `windowin-plugin` topic + 带 zip 的 Release，`tagged.yml` 会把它
收进 `dist/tagged.json`，WindowIn 的插件市场里标为「社区」，署你的仓库名。

### One id already listed

同一个 id 只认一条：`registry.json` 里的条目优先（宿主合并时按 id 去重，registry 在前），
`tagged.json` 里同 id 的会被忽略。要更新已有 id 的插件，改它原来的仓库/条目即可，不要另开一条。

## Publishing

- **自动发现列表**：`tagged.yml` 每小时（`17 * * * *`）跑 `scripts/tagged.mjs`，重建 `dist` 分支的
  `tagged.json`；某次读不到的仓库沿用上一份文件里的条目。
- **官方/维护者收录插件**（`registry.json`）：
  1. 在插件仓（官方取数后端插件在私有仓 `WindowIn-community/windouyin`）构建并打 `<id>-<version>.zip`；
  2. 发 GitHub Release，把 zip 挂成资产，记下 sha256（asset digest）与资产 API 地址；
  3. 改 `registry.json` 里对应条目的 `version` / `asset` / `url` / `apiUrl` / `sha256` / `size`；
  4. 提 PR（`pr.yml` 跑 `scripts/check.mjs` 与测试）→ 合并即生效。
- **本仓 `packages/` 里的插件**：改 `packages/<id>/plugin.json` 的版本和源码 → PR（`check` +
  `ours-only`）→ 合并；Release 资产由维护者按上面的流程发布并登记到 `registry.json`。
