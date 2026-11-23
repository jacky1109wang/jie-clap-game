# 把《结 · 拍手对战》放到 GitHub

目标：

- 源码进 GitHub 仓库；
- 用 GitHub Pages 提供一个可直接玩的网页；
- EXE / zip / 预告片放到 Releases，不塞进 Git 历史。

当前目录已经准备好：

- `.gitignore`：排除 128 MB 预告片、EXE、压缩包、缓存；
- `docs/index.html`：可直接玩的单文件网页；
- `docs/.nojekyll`：避免 Pages 走 Jekyll。

---

## 一、安装 GitHub Desktop（推荐新手）

1. 打开 <https://desktop.github.com/download/>。
2. 下载 Windows 版并安装。
3. 启动后选择 **Sign in to GitHub.com**。
4. 浏览器会打开 GitHub 登录页，登录你已注册的账号。
5. 授权后回到 GitHub Desktop。

GitHub Desktop 自带 Git，不需要另外安装 Git。

---

## 二、把当前文件夹变成 Git 仓库

1. 打开 GitHub Desktop。
2. 菜单 **File → Add local repository...**。
3. 选择：

```text
D:\文档\deepseek-harness\default-workspace\jie-clap-game
```

4. 如果提示：

```text
This directory does not appear to be a Git repository.
Would you like to create a repository here instead?
```

点击 **create a repository**。

5. 填写：
   - Name：`jie-clap-game`
   - Description：`结 · 拍手对战 — 单人卡牌对战`
   - Local path：保持当前目录
   - 不要勾选 “Initialize this repository with a README”，因为已经有 README。
6. 点击 **Create Repository**。

此时左侧会显示 `Changes`，`docs/index.html` 等文件会被列出，大文件不会出现。

---

## 三、第一次提交

1. 左下角 Summary 填：

```text
Initial commit: 1.0-alpha_test playable build
```

2. 点击 **Commit to main**。
3. 如果提示要设置姓名/邮箱，按提示填写，或使用 GitHub 账号邮箱。

---

## 四、发布到 GitHub

1. 顶部点击 **Publish repository**。
2. 填写：
   - Name：`jie-clap-game`
   - Description：`结 · 拍手对战`
   - **取消勾选 Keep this code private**（公开仓库最容易开 Pages）
3. 点击 **Publish repository**。
4. 浏览器打开仓库，确认文件已经上传。

> 如果仓库已经在 GitHub 上创建过，不要重复 Publish；在 GitHub Desktop 里用 **Repository → Repository settings → Remote** 添加远程地址，或直接用命令行 push。

---

## 五、开启 GitHub Pages

1. 打开仓库页面。
2. 点击 **Settings**。
3. 左侧选择 **Pages**。
4. 在 **Build and deployment** 中：
   - Source：**Deploy from a branch**
   - Branch：**main**
   - Folder：**/docs**
5. 点击 **Save**。
6. 等 1–3 分钟，刷新 Pages 页面。

访问地址：

```text
https://你的用户名.github.io/jie-clap-game/
```

例如用户名是 `abc`，就是：

```text
https://abc.github.io/jie-clap-game/
```

第一次打开可能较慢，因为 HTML 内嵌了策略表和音频。

---

## 六、发布 EXE / zip（用 Releases，不要提交进 Git）

1. 打开仓库首页。
2. 右侧点击 **Releases → Create a new release**。
3. Tag 填：

```text
v1.0-alpha_test
```

4. Title 填：

```text
1.0-alpha_test — Boss 阶段 AI / 成就系统
```

5. 在附件区域上传：
   - `dist\结-拍手对战-网页版.zip`
   - `dist\结-拍手对战-未签名.exe`（如果你愿意公开未签名版）
6. 点击 **Publish release**。

这样下载链接稳定，也不会把 9 MB 的 EXE 写进 Git 历史。

---

## 七、以后更新游戏

每次改完游戏：

1. 重新生成单文件网页：

```powershell
cd "D:\文档\deepseek-harness\default-workspace\jie-clap-game"
python tools\build_standalone.py
```

2. 更新 Pages 文件：

```powershell
Copy-Item "dist\结-拍手对战.html" "docs\index.html" -Force
```

3. 打开 GitHub Desktop：
   - 查看 Changes；
   - Summary 写这次改了什么；
   - Commit to main；
   - Push origin。

4. Pages 会自动重新部署，通常 1–3 分钟生效。

---

## 八、命令行方式（可选）

如果你后来安装了 Git，也可以在项目根目录执行：

```powershell
git init
git add .
git commit -m "Initial commit: 1.0-alpha_test playable build"
git branch -M main
git remote add origin https://github.com/你的用户名/jie-clap-game.git
git push -u origin main
```

第一次 push 会弹出 GitHub 登录窗口，按提示授权即可。

---

## 九、注意事项

### 不要提交

- `*.pfx` / `*.p12` / 私钥；
- 身份证、证书申请资料；
- 128 MB 的预告片与录屏帧；
- 签名后的 EXE（放 Releases）。

### 私有仓库与 Pages

免费账号最简单的方式是 **public 仓库 + main/docs Pages**。  
私有仓库的 Pages 权限取决于账号计划，新手不建议一上来折腾。

### 文件大小

GitHub 单文件硬限制约 100 MB；仓库建议控制在 1 GB 内。  
当前 `.gitignore` 已经把大文件排除，正常提交只有几十 MB。

### 许可证

公开仓库如果不放 `LICENSE`，默认是“保留所有权利”，别人不能合法复用。  
如果你想让别人自由使用，可以加 MIT；如果不想，就保持现状，并在 README 写明“禁止商用/转载”。

### EXE 的未知发布者

GitHub Releases 里的未签名 EXE 仍然可能触发 SmartScreen。  
不想处理签名，就在 Release 说明里引导玩家下载 zip/网页版。
