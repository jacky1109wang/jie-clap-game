# 制作「结 · 拍手对战」EXE

当前 EXE 是一个 **Windows 便携启动器**：

1. 把内嵌的 `jie-standalone.html` 解压到 `%LOCALAPPDATA%\JieClapDuel\jie-clap-duel.html`。
2. 优先用 Microsoft Edge 的 App 模式打开。
3. 没有 Edge 时退回系统默认浏览器。

它不是 Electron/NW.js，不会额外安装浏览器内核；游戏本身仍是一个单文件网页。

---

## 一、先确认这台电脑有构建工具

在 PowerShell 中执行：

```powershell
# 1. .NET Framework 的 C# 编译器
Test-Path "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

# 2. Python
python --version

# 3. 单文件网页是否已经存在
Test-Path ".\dist\jie-standalone.html"
```

正常结果：

- 第 1 条返回 `True`
- 第 2 条能打印 Python 3.x
- 第 3 条返回 `True`（没有也没关系，构建脚本会自动生成）

Windows 10/11 一般自带 `.NET Framework 4.8`，所以 `csc.exe` 通常已经存在。

---

## 二、方式 A：双击一键制作（推荐）

进入项目文件夹：

```text
D:\文档\deepseek-harness\default-workspace\jie-clap-game
```

双击：

```text
制作EXE.bat
```

脚本会：

1. 调用 `tools\build_standalone.py` 重新生成 `dist\jie-standalone.html`；
2. 用 .NET Framework 的 `csc.exe` 编译启动器；
3. 把 HTML 作为资源嵌入 EXE；
4. 输出：

```text
build\unsigned\JieClapDuel-unsigned.exe
```

看到「完成」后按任意键关闭窗口。

---

## 三、方式 B：在 PowerShell 中手动执行

在项目根目录打开 PowerShell：

```powershell
cd "D:\文档\deepseek-harness\default-workspace\jie-clap-game"

powershell -NoProfile -ExecutionPolicy Bypass -File ".\tools\build_exe.ps1"
```

如果只想先构建网页、不编译 EXE：

```powershell
python .\tools\build_standalone.py
```

成功时会看到：

```text
built: ...\dist\结-拍手对战.html
copy : ...\dist\jie-standalone.html
已生成未签名 EXE：...\build\unsigned\JieClapDuel-unsigned.exe
```

---

## 四、测试 EXE

先确认关闭正在运行的旧版本，然后：

```powershell
Start-Process ".\build\unsigned\JieClapDuel-unsigned.exe"
```

首次启动会释放 HTML 到：

```text
%LOCALAPPDATA%\JieClapDuel\jie-clap-duel.html
```

如果只想测试解包、不打开浏览器：

```powershell
.\build\unsigned\JieClapDuel-unsigned.exe --extract-only
```

然后检查：

```powershell
Get-Item "$env:LOCALAPPDATA\JieClapDuel\jie-clap-duel.html"
```

---

## 五、为什么现在没有直接分发 EXE

当前 `build\unsigned\JieClapDuel-unsigned.exe` **没有代码签名**。

可能出现：

- Windows SmartScreen 提示「未知发布者」；
- 文件属性里没有可信发布者；
- 某些启用了 Application Control 的电脑会直接阻止运行（本机实测会被策略阻止，这不是程序参数能合法绕过的）。

因此：

- **内部测试**可以用未签名 EXE；
- **正式转发**建议签名，或者直接分发 `dist\结-拍手对战.html` / zip。

不要为了运行未签名 EXE 去关闭系统安全策略。

---

## 六、给 EXE 签名（正式分发）

你需要一张 **Windows Code Signing Certificate**（OV 或 EV）。  
证书不是免费的，也不能用自签名证书冒充可信发布者。常见签发机构：DigiCert、Sectigo、GlobalSign、SSL.com、Certum、Azure Trusted Signing。

> 2023 年之后，代码签名证书的私钥通常要求放在硬件令牌/HSM/云签名服务中。  
> 新证书不一定还能导出 PFX；购买前先问清楚交付形式：**PFX 文件 / 硬件令牌 / 云签名**。

### 6.1 购买与验证

1. 在 CA 官网选择 **Code Signing Certificate**（OV 或 EV）。
2. 提交个人或企业身份资料；OV/EV 需要人工审核，通常 1–5 个工作日。
3. 按 CA 指引生成密钥：
   - 拿到 PFX：妥善保存，不要上传网盘；
   - 拿到硬件令牌：安装厂商驱动/中间件；
   - 云签名：按厂商工具或 CI 插件操作。
4. 确认证书用途包含 **Code Signing**，并且有对应私钥。

### 6.2 情况 A：你拿到的是 PFX 文件

在项目根目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File ".\tools\sign-exe.ps1" `
  -PfxPath "D:\证书\codesign.pfx" `
  -ExePath ".\build\unsigned\JieClapDuel-unsigned.exe"
```

脚本会：

1. 提示输入 PFX 密码；
2. 导入证书到当前用户证书库；
3. 用 SHA-256 签名；
4. 连接 DigiCert 时间戳服务器；
5. 验证签名状态；
6. 最后从证书库移除临时导入的证书。

如果不想用脚本，也可以直接：

```powershell
$pwd = Read-Host "PFX 密码" -AsSecureString
$cert = Import-PfxCertificate `
  -FilePath "D:\证书\codesign.pfx" `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -Password $pwd

Set-AuthenticodeSignature `
  -FilePath ".\build\unsigned\JieClapDuel-unsigned.exe" `
  -Certificate $cert `
  -HashAlgorithm SHA256 `
  -TimestampServer "http://timestamp.digicert.com" |
  Format-List Status, StatusMessage, SignerCertificate
```

### 6.3 情况 B：证书在证书库 / EV 硬件令牌里

先插好令牌，安装厂商中间件，然后列出代码签名证书：

```powershell
Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
  Format-Table Subject, Thumbprint, NotAfter -AutoSize
```

找到你的证书后签名：

```powershell
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
  Where-Object { $_.Subject -like "*你的发布者名称*" } |
  Select-Object -First 1

Set-AuthenticodeSignature `
  -FilePath ".\build\unsigned\JieClapDuel-unsigned.exe" `
  -Certificate $cert `
  -HashAlgorithm SHA256 `
  -TimestampServer "http://timestamp.digicert.com" |
  Format-List Status, StatusMessage, SignerCertificate
```

签名时令牌驱动会要求输入 PIN。  
如果 `Set-AuthenticodeSignature` 不支持你的令牌，使用厂商工具或 Windows SDK 的 `signtool.exe`：

```powershell
signtool sign /sha1 "证书指纹" /fd SHA256 `
  /tr "http://timestamp.digicert.com" /td SHA256 `
  ".\build\unsigned\JieClapDuel-unsigned.exe"
```

### 6.4 情况 C：云签名服务

如果 CA 提供的是 DigiCert KeyLocker、SSL.com eSigner、Azure Trusted Signing 等云签名：

1. 按厂商文档安装签名工具/扩展；
2. 登录并完成身份验证；
3. 对 `build\unsigned\JieClapDuel-unsigned.exe` 执行签名；
4. 用下面的命令验证结果。

### 6.5 签名后验证

```powershell
Get-AuthenticodeSignature ".\build\unsigned\JieClapDuel-unsigned.exe" |
  Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
```

理想结果：

```text
Status : Valid
```

也可以：

```powershell
signtool verify /pa /v ".\build\unsigned\JieClapDuel-unsigned.exe"
```

### 6.6 签名后仍被拦截怎么办

- **SmartScreen「未知发布者」**：确认 `Status` 是 `Valid`；新证书需要下载信誉积累，EV/云签名也不保证立刻无提示。
- **Application Control / WDAC 阻止**：这不一定信任所有 CA 证书，可能只允许策略白名单里的发布者。签名不能保证绕过公司/学校策略。
- **`HashMismatch`**：签名后文件被修改过；重新构建再签。
- **找不到代码签名证书**：证书用途不对、私钥不在本机、或没有安装中间证书。
- **自签名证书**：只能证明“文件由你签过”，不会让 Windows 信任发布者，不能作为正式分发方案。

### 6.7 分发

签名完成后：

1. 把 `build\unsigned\JieClapDuel-unsigned.exe` 复制到 `dist\`；
2. 重新生成校验文件（如需要）；
3. 分发签名后的 EXE；
4. 不要再修改或重打包 EXE，否则签名失效。

---

## 七、常见问题

### 1. 找不到 `csc.exe`

安装 **.NET Framework 4.8 Developer Pack**，或确认路径：

```text
C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe
```

### 2. `python` 不是内部或外部命令

安装 Python 3，并勾选「Add Python to PATH」。

如果只有 `py` 启动器，可以把 `tools\build_exe.ps1` 中的：

```powershell
$python = (Get-Command python).Source
```

改成：

```powershell
$python = (Get-Command py).Source
```

并把构建命令改成 `& $python -3 "tools\build_standalone.py"`。

### 3. 提示「应用程序控制策略已阻止此文件」

这是系统 Application Control / WDAC 策略在阻止**未签名** EXE，不是游戏崩溃。

处理方式：

- 使用已签名的 EXE；
- 或在没有该策略的测试机上运行；
- 或直接运行网页版 `dist\结-拍手对战.html`。

不要尝试通过改名、压缩、参数或关闭安全策略来绕过。

### 4. 启动后没有 Edge App 窗口

检查 Edge 是否安装。没有 Edge 时启动器会退回默认浏览器打开本地 HTML。

### 5. 想更新 EXE 内容

每次修改游戏后重新执行：

```text
制作EXE.bat
```

EXE 会把最新的 `dist\jie-standalone.html` 作为资源重新嵌入。
