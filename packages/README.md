# packages

这里放 **WindowIn-community 维护者照看的公开插件**（每枚插件一个目录：`packages/<id>/`，里面是 `plugin.json` + 源码 + 打包脚本）。
`registry.json` 里 `repo` 指向本仓的条目必须在这里有对应的 `packages/<id>/`（`scripts/check.mjs` 会查）。

当前没有公开的维护者插件：官方取数后端插件 `WinDouYin.Douyin` 的源码在私有仓
[`WindowIn-community/windouyin`](https://github.com/WindowIn-community/windouyin)，由 `registry.json` 收录。

第三方插件**不用**提交到这里：放在你自己的 GitHub 仓库，给仓库打上 `windowin-plugin` topic，
再发一个带 `<id>-<version>.zip` 的 Release 即可（见根目录 README「Write your own」）。
