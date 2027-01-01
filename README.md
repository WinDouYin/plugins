# WindowIn 插件目录

WindowIn 的插件市场读这里的两份文件：

| 文件 | 分支 | 谁维护 | 说明 |
| --- | --- | --- | --- |
| `registry.json` | `main` | 人工 | 官方推荐列表（`community: false`），条目可直接写下载地址 |
| `tagged.json` | `dist` | 自动 | GitHub topic `windowin-plugin` 搜到的插件（`community: true`），`tagged.yml` 每小时重建 |

宿主（`WindowIn.Plugin/PluginCatalog.cs`）依次读：

1. `https://raw.githubusercontent.com/WindowIn-community/WindowIn-plugin/main/registry.json`
2. `https://raw.githubusercontent.com/WindowIn-community/WindowIn-plugin/dist/tagged.json`（超过 48 小时视为过期）
3. 国内镜像 `https://cdn.jsdelivr.net/gh/WindowIn-community/WindowIn-plugin@main/registry.json` / `@dist/tagged.json`
4. 环境变量 `WINDOWIN_PLUGIN_CATALOG`：一个 JSON 地址（放最前）或 `off`（不联网，只列已安装）

## 发布自己的插件（不用提 PR）

1. 把插件放进你自己的公开 GitHub 仓库，仓库根目录放 `plugin.json`（格式见 WindowIn 仓的 `WindowIn.Plugin/README.md`），并给仓库打上 **`windowin-plugin`** topic；
2. 发一个 GitHub Release，资产放 `<id>-<version>.zip`（解压后是 `plugin.json` + 入口程序集 + 私有依赖）；
3. 等 `tagged.yml` 跑一轮（最多一小时），你的插件就会出现在 WindowIn 的插件市场里，署你的仓库名。

`plugin.json` 可选字段 `contract`（`DouyinPluginContract.Version`，缺省视为 1）写进目录条目后，宿主会先按它过滤不兼容的插件。

## 条目字段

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
  "sha256": "…",
  "size": 733119,
  "contract": 1,
  "capabilities": ["login", "resources", "nav"],
  "icon": "",
  "summary": { "zh": "…", "en": "…" },
  "stars": 0,
  "community": false
}
```

宿主只接受 `url` 为 `https://github.com/<owner>/<repo>/releases/download/...` 且 `<owner>/<repo>` 与条目的 `repo` 一致的下载地址；`sha256` 有值时下载后校验。

私有仓的插件（例如官方 `WindowIn-community/windouyin`）匿名下载会 404：宿主在环境变量 `WINDOWIN_GITHUB_TOKEN`（或 `GITHUB_TOKEN`）有 GitHub 令牌时，改走条目的 `apiUrl`（`https://api.github.com/repos/<owner>/<repo>/releases/assets/<id>`，`Accept: application/octet-stream`）。

## 官方插件

官方取数后端插件 `WinDouYin.Douyin` 在私有仓 [WindowIn-community/windouyin](https://github.com/WindowIn-community/windouyin) 维护，由 `registry.json` 收录。
