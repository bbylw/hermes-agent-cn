# 源码更新完成阶段的职责归属

## 阶段边界

命令进程负责准入控制、更新锁及输出生命周期管理、更新前盘点、全量 Agent 快照、Gateway 暂停、Git 选择/暂存（stash）/恢复以及语法/HEAD 保护检查，并负责 ZIP 下载/暂存准备/脏状态复查/版本嫁接/切换替换。命令进程会在切换代码之前导入收尾传输通道。一旦最终代码树确定（包括上游合并），Git、已是最新时的重试以及 ZIP 路径都会向**该代码树中的** `update_completion.py` 发送一个带版本号的 JSON 请求。命令进程内不会驱逐或重新加载任何已缓存的应用模块。

该请求携带规范化的源码路径/主目录、桌面端产品选择、交互模式与 Gateway 模式、更新前版本、当前活跃及同级快照标识符、序列化的运行时计划、未关闭的回执标识/数据以及 Windows 暂停令牌。请求中只包含数据，绝不包含可调用对象或 pickle 序列化内容。在 POSIX 上，`stdin` 保持继承以便响应交互式配置提示；在 Windows 上，子进程运行在独立的无窗口控制台中，永远无法收到用户输入，因此会向其传入已关闭的 `stdin` 管道，所有提示均走文档中规定的非交互路径。Gateway 模式保留其非交互行为。子进程的输出保持可见，并由父进程的更新输出流同步镜像。

## 新代码归属方

仅依赖标准库的入口点使用可用 Python 配合 `-I -S` 启动，从而避免旧的 `site-packages` 或可执行 `.pth` 文件被初始化。在从新检出代码导入任何模块之前，私有字节码缓存前缀会隔离旧的缓存文件。其显式导入路径指向新的检出目录。它调用新的 PM 接口来准备所记录的依赖并集，随后使用新的激活环境启动选定的 Python。该解释器同样在禁用 site 初始化的情况下启动，然后由运行时归属方在发生任何应用模块导入之前租用并激活其选定的代际。只有该解释器会导入应用层的收尾代码。相同的回执/关联标识会跨越这一准备边界（包括 PM 结果）。基于选定 Python 的收尾阶段负责启动器发布、构建器执行、缓存失效、全量 Agent 的配置/状态/技能维护、进程扫描、集群重启、Windows 恢复、控制面板去重以及最终验证。

现有的按类型重启和中止恢复算法保持不变；即使没有跨代际混用导入，瞬态的进程管理器/进程故障也依然可能发生。唯一消失的是清理/重载的权宜方案以及各自独立的重试/ZIP 尾部组合逻辑。Gateway 退出状态会在重启可能终止更新器所在的 cgroup 之前写入。验证阶段负责发布最终回执。

## 提交点之后任何步骤都不会导致更新失败

一旦代码树完成切换，除非代码本身被回滚，否则 `hermes update` 一律以 0 退出。每个收尾步骤相互独立：无论启动器发布、产品构建（即使其中一个失败，TUI/Web/Desktop 仍会各自尝试）、配置迁移、字节码清扫、Gateway 重启/验证、Windows 恢复还是已退役渠道接管发生失败，都会打印一行 `⚠` 提示，并以 `{step, reason}` 形式追加到回执的 `followups` 中，同时回执的 `outcome` 仍保持 `"success"`。各步骤自身的待办义务会继续保持激活状态：尾部流程（启动器、构建、维护、配置迁移）对应 `source-completion-pending`；Gateway 对应主机集群重启义务（CLI 启动警告会持续指出该义务；未完成的重启会在该义务上记录更新前的 Gateway 列表，因此启动时即崩溃的 Gateway 会一直处于待重启状态，直到它真正基于当前检出代码提供服务为止，而不会因当时无运行中 Gateway 就被消解）；字节码清扫则对应未加盖戳记的字节码指纹。字节码清扫还会删除因新提交移除文件而变空的每个目录（与指纹所记录的提交进行比对）：当被移除的包目录中仍存在 `__pycache__` 时，git 会保留该目录，而一旦清除了 `__pycache__`，空目录会被当作空的命名空间包导入，从而遮蔽该包的新位置。只有空目录会被移除；只要目录内仍保留任何文件，就会原样留存。手动 pull 之后，启动时的清扫也会执行相同逻辑。下一次启动或执行 `hermes update`——包括同样会运行这套收尾流程的 "Already up to date" 路径——都会对其进行重试。如果某台主机已针对当前提交标记为 "restarted"，但其集群进程仍未运行在该检出版本上，则会再次触发重启，而不会陷入死胡同。退出码 2（被拒绝/并发冲突）和退出码 1（未提交任何更改或已回滚）仍保留其原有含义。

Agent 同步遵循尽力而为策略：`_sync_profiles_after_update` 会按 Agent 打印错误并继续执行，因此这类错误不会记为待办义务。只有当同步异常逃逸出该步骤时（例如抛出 `SystemExit`），才会成为 `profile_sync` 后续事项并使 `source-completion-pending` 保持激活。

Windows 下的 Gateway 恢复在提交点之后仅尝试一次：由收尾子进程执行，或在依赖尚未就绪时由父进程执行。其失败会记录为 `windows_resume` 后续事项。命令自身的退出路径及其 `atexit` 兜底逻辑不会再次运行恢复，而仍然缺失的恢复操作（子进程未返回响应）也会以同样方式上报，而不会抛出异常。历史接管收尾入口（`update_finish`）同样会将该失败记录为后续事项并保留原有退出状态。

在更新运行期间，回执具有持久化保障：`begin_update_receipt` 会将其以 `outcome: "running"` 写入本次运行专属的归档文件、`latest-update.json` 和 `latest.json`，并在每个阶段边界刷新它，因此被强杀的更新也会留下自身记录。下一次更新会将对应进程已不存在的 `running` 记录标记为 `interrupted`（注明其最后所处阶段）并进行报告。回执以及 `update.log` 的 tee 输出始终解析到根主目录（`hermes_constants.get_default_hermes_root()`），绝不会落入粘滞 Agent 的目录；其读取方（`hermes logs update`、调试诊断包、控制面板的更新状态、pm 的同步回执）同样如此。

收尾引导程序中的依赖准备（`ensure_tools_for_sync`、`pm.sync_venv`）同样在代码树切换之后运行：其失败会记为 `dependencies` 后续事项（`"dependencies not installed yet — the next launch retries"`），退出码为 0，同时尾部待办义务保持激活；若已完成准备的子进程未返回结果即死亡，则记为 `completion` 后续事项。该失败还会关联记录到当前代码树的依赖输入上，就像启动时同步失败的处理方式一样（`venv_sync.record_failed_sync`）：失败的同步不会提交任何更改，因此先前选定的依赖代际会继续保留，被本次更新暂停的 Gateway 会基于该旧代际重启，而不是等到后续某次启动再尝试（那次重试同样可能以相同方式失败）（`update_pause_record._deps_hold_resume`）；恢复提示会说明它们当前运行在旧版依赖上，并提示再次运行 `hermes update`，然后运行 `hermes gateway restart`。更新过程以此方式恢复的 Gateway 会直接基于该代际启动，而不会在更新所持有的声明下再次执行同步（`venv_sync.prepare_launch`）。该记录也会计入启动重试预算（`completion_retry_state`）：下一次启动仍会立即重试，若同步或尾部流程再失败一次，便会触发退避等待。当后续某次同步成功时，不会触发任何 Gateway 重启：集群重启的跳过判定仅比较代码提交（`update_cmd_fleet._fleet_restart_skip_reason`），而完成同步的启动过程本身不会重启任何 Gateway。提交点之后的 Ctrl-C 会将本次运行关闭为 `interrupted`（退出码 130，绝非 `failed`），并提示新代码已就位、剩余步骤仍待执行。

另外两个提交后通道也遵循相同规则。当 Gateway 重启失败时（systemd 单元、中止恢复或 Windows 服务恢复），Gateway `/update` 标记（`.update_exit_code`）仍会保留已提交的结果：重启欠账体现在 `gateway_restart` 后续事项、主机待办义务以及转发输出中的 `⚠` 提示行上，绝不会显示为“failed”通知。如果回执存储拒绝终态写入，系统会打印 `⚠ Update receipt not written`，收尾子进程则向父进程返回其在内存中定稿的关联终态记录，因此退出状态仍为 0；只有用户侧操作（如 stash 中仍留有本地修改）才会继续以 1 退出。

## 父进程生命周期与故障处理

父进程会等待子进程并透传其精确的非零退出码（信号会被映射为 Shell 风格的 128+signal）；提交点之后的步骤失败绝不会产生非零退出码。子进程不能仅靠以 0 退出就算成功：必须返回带有匹配回执标识的终态响应。该响应会带回已变更的 Windows 令牌，使父进程注册的紧急恢复逻辑不会重复执行已完成的工作。正常情况下，父进程在收尾时不会自行执行任何维护操作。

在收到子进程终态定稿的确认之前，父进程会一直保留其原始回执；如果子进程输出缺失或失败，该回执仍可供现有的命令边界失败定稿器使用。即使应用模块无法导入，基于标准库的引导程序也会返回带关联标识的 PM 失败数据，并在每个进程边界规范化负值信号退出码。POSIX 下的收尾进程拥有独立的会话/进程组；取消操作会在释放锁之前终止整个进程组（Windows 则通过保留的子进程标识调用 `taskkill /T` 终止进程树）。父进程会在启动收尾进程之前记录待处理的集群义务，即使在无法开始准备阶段时也是如此。当子进程无法执行或被强杀时，父进程的紧急 Windows 恢复机制仍作为兜底生命周期义务存在。失败的子进程绝不会清除待处理的集群义务。一旦开始维护阶段，便不再执行自动代码回滚（SQLite 快照仅用于文件丢失恢复，而非代码回滚）。

### 恢复代码受损

启动时的检出目录修复要求检出锁与子进程托管运行器均可正常导入。如果任一模块损坏，启动流程会以 `Cannot safely repair` 中止并保留更新中断标记，而不会在缺乏互斥保护的情况下写入。已经导入完好代码的更新器，即使磁盘上的模块受损，仍能持有锁并写入检出目录。应等待正在运行的更新先完成。

这些修复代码位于被强杀的切换操作可能撕裂的代码树中（`hermes_bootstrap.py`、`hermes_cli/__init__.py`、`_early_recovery.py`、`update_lock.py`、`update_custody.py`）。在 git 执行任何写入前，每次代码树切换都会将切换起始提交上已提交的这些恢复/锁/托管模块，发布到工作树之外的 `<git dir>/hermes-update-recovery/<pre>/`（以标记中的 `pre` 字段——即完整提交 ID，别无其他——为键），并附带记录每个文件 blob ID 的 `MANIFEST`；在重命名之前会对文件和目录执行 fsync。当该标记存在且检出目录自身导入失败时，已生成安装的启动器（`.hermes/bin/hermes`）只有在每个文件的哈希都与清单 ID 一致时，才会运行这份已发布的副本。如果副本缺失、残缺或来源不明（或由旧版更新器运行而根本没有副本），则会先从 `pre` 对应的 git 对象库重建（使用 `--no-replace-objects`，调用已记录的 git 或 `PATH` 中的绝对路径条目，绝不从当前目录查找），并以同样方式校验。随后：仅加载标准库与该副本，使用相同的恢复声明和检出锁（若存在活跃写入方，则输出 `Not repairing the checkout now` 并以 1 退出，不打印 traceback），接着从恢复后的代码树重新启动。局限性：其他入口点（如 `python -m hermes_cli.main`、`hermes-agent` 钩子）没有此回退机制；在此回退机制出现之前生成的启动器也没有此能力，因此在首次更新到包含此代码的版本期间（当时运行的是旧启动器）被强杀并不在覆盖范围内；若 `pre` 对应的代码树本身缺少检出锁或托管运行器，也不会启用该副本。

### Git 路径上的行为变更

相对于引入事务性更新机制之前的更新器，本设计包含以下预期差异（供编写发行说明参考）：

- Windows ZIP 回退路径仅在未动过的检出目录上运行。一旦 git 已经执行过 stash、分支切换或半途移动了代码树，ZIP 覆盖层（会替换所有顶层条目）就会掩盖这一状态，因此此时会直接报 git 错误并失败，而不再回退到 ZIP。
- 提交点会在 git 写入之前先激活收尾尾部、集群重启与中断标记。如果其中任何一项无法持久化，更新会立即停止并保持检出目录原封不动：在缺少这些保障的情况下移动代码树会导致进入“尾部永远不运行”的状态。
- 启动文件（启动器及 `hermes_bootstrap` 的导入闭包）会在切换前在目标提交上由满足目标 `requires-python` 要求的解释器（先查 `uv python find`，再查 `python3.N`）进行预编译。如果未安装符合要求的解释器，拒绝信息会明确指出需要安装的 Python 版本。预检通过单次 `git cat-file --batch` 完成。目标版本在 `pyproject.toml`（`[tool.hermes] update-startup-files`）中声明其启动文件列表，因此若某次提交移动了其中某个文件，会按新路径进行判定；若目标缺少列表中声明的某个文件，则会拒绝本次更新。未配置该列表的目标版本则按当前运行中更新器的 `_UPDATE_CRITICAL_FILES` 进行判定，并跳过不存在的文件（兼容旧版本）。
- 每次切换都会指明解析后的具体提交 ID，而非引用，并且仅当 `HEAD` 确实到达该提交后才会清除中断标记。如果在切换期间分支发生移动，则会报告切换失败。待办的重启义务按切换实际落定的 `HEAD` 计算。
- 派生仓库的上游快进合并在移动前也按同样方式判定。损坏的上游提交会触发整个更新的回滚。
- 如果恢复标记的目标提交已丢失（如因 gc 或重新克隆），只有在处于 `pre` 且已追踪文件树干净时才会将其退役清除。在此之前，每次启动都会发出警告。

## 历史兼容接口

从所有已发布更新器的完整可达历史中冻结的名称均保持可解析。历史依赖钩子保留仅依赖标准库的接管桥接：旧父进程会继续等待、传递回执/恢复状态，但绝不会恢复已退役的安装器。新近退役且被明确标记为未完成的准备钩子与模块重载钩子会以非零状态停止，并要求重新运行 `hermes update`；它们无法凭空构造缺失的收尾请求。当前的 Git、已是最新及 ZIP 调用方仅使用规范化的收尾传输通道，而不使用历史接管入口。未冻结的仅分支重试组合逻辑将被直接删除，而非保留兼容垫片。ACP 便捷命令的发布复用启动器归属方的 `expose_cli`；历史 ACP 入口仅作为适配器存在，绝不作为第二个写入方。冻结集合绝不会被裁剪或替换为仅覆盖 tag 的版本。当前路径上的新导入会与该历史集合取并集。
## 验证

测试中仅使用隔离的主目录、一次性 Git 仓库以及模拟的依赖/构建/服务适配器。验证流程覆盖：缓存了不兼容模块的旧进程在经历真实 Git 切换至新代码时的表现、选定 Python 环境的执行、回执标识与快照传输、非零/异常子进程退出、锁释放以及 Windows 令牌返回。现有专项测试已覆盖脏 ZIP 检查/嫁接（graft）、快照、集群对账、监督器（supervisor）时序及历史导入。原生服务重启以及 Windows/macOS 验收测试仍作为独立的必选测试通道；本实现的测试运行不会触及任何线上用户服务或用户状态。

## 崩溃单元矩阵

矩阵中的每个单元都会在更新的某个节点强制终止真实的 `hermes update`（或桌面端交接脚本），随后断言用户应得的保障：下一次 `hermes` 启动能够正常运行；在该次启动后，工作区检出状态严格等于更新前的提交或目标提交（包括 HEAD 及所有受追踪文件的每个字节：`git status` 干净且 `git diff --quiet HEAD` 通过；每个目标提交都会修改每次启动必然导入的模块）；且终止的更新所遗留的任何残留物（如 git 锁文件、`.hermes-update-in-progress`）均不会阻塞下一次更新。
若某单元的修复仍处于未合入的 PR 中，则仅在其所有前置断言之后，将最终断言包裹在 `known_failure`（`tests/e2e/core/_pending_fixes.py`）中：它只会在匹配该缺陷精确报错信息时标记为 XFAIL，遇到其他任何错误均会直接失败，且一旦修复合入便会通过（无论测试与修复哪一方先合入）。在集成批次的验收运行中，不允许此类宽容处理：`HERMES_E2E_STRICT_ACCEPTANCE=<owner>`（即 `ci.yaml` 和 `windows-install-update-e2e.yml` 的 `strict_acceptance` 手动触发输入参数，例如 `gh workflow run windows-install-update-e2e.yml --ref <branch> -f strict_acceptance=upd-txn`）会将所有原因以 `<owner>:` 开头的已知缺陷直接视为失败（设为 `1` 时则将所有缺陷视为失败）。所有终止触发点均基于可观测状态（例如根据 argv 在进程树中识别 git 子进程、在存在 `index.lock` 时通过过滤器将 git 阻塞在检出阶段、直接从引用文件读取 HEAD、监控交接脚本的更新子进程及其标记文件），绝不使用固定休眠等待。

| 单元 | 终止点 | 测试 | 修复通道 |
| --- | --- | --- | --- |
| Windows `mid_fetch` | 在更新的 `git fetch` 子进程运行期间执行 `taskkill /T /F` | `tests/e2e/core/windows_update/test_crash_cells.py::test_update_killed_mid_fetch_leaves_a_runnable_install` | 已通过（green） |
| Windows `mid_git` | 在快进合并（fast-forward）检出期间执行 `taskkill /T /F`：测试框架在安装目录的 `.git/config` 和 `.git/info/attributes` 中设置的 smudge 过滤器会在 `git merge` 写入 `hermes_constants.py` 时将其挂起（此时持有 `index.lock`，另有两个文件已更新至目标版本，而该文件处于已取消链接状态） | `tests/e2e/core/windows_update/test_crash_cells.py::test_update_killed_mid_git_leaves_a_runnable_install` | #132361（遗留的 `.git/index.lock`；启动时的中断拉取修复逻辑曾直接调用裸 `git` 命令，但仅装有安装程序自带 Git 的机器上并不存在该命令）；此外，启动器在 `hermes_bootstrap` 执行修复前就导入了 `hermes_constants`，导致已取消链接的模块在每次启动时率先崩溃：现在启动器会在导入任何其他检出模块之前先执行修复。该项在测试流程中最后运行 |
| Windows `tree_moved` | 检出刚切换至目标提交后、更新尚未完成前 | `tests/e2e/core/windows_update/test_crash_cells.py::test_update_killed_after_the_tree_moved_leaves_a_runnable_install` | main 分支已通过 |
| Windows `desktop_handoff` | 在其 `hermes update` 子进程运行期间终止 `scripts/desktop-update/windows.ps1` 及整个进程树 | `tests/e2e/core/windows_update/test_crash_cells.py::test_desktop_handoff_killed_mid_run_leaves_a_runnable_install` | main 分支已通过 |
| Windows `orphaned_update` | 仅终止 `windows.ps1`（不带 `/T`）；其 `hermes update` 子进程继续运行，且在退出前必须保持标记文件处于存活（LIVE）状态，退出后再将其清除 | `tests/e2e/core/windows_update/test_crash_cells.py::test_desktop_handoff_script_killed_alone_keeps_the_marker_live_until_its_update_ends` | #132354 + #132365（第 4 行委托处理） |
| POSIX 提交点 | 按所属通道划分 | `tests/e2e/core/upgrade/<area>/test_hostile_<lane>.py` | 拥有该文件的对应通道 |

上述 Windows 单元在 Windows 安装与更新端到端测试（`.github/workflows/windows-install-update-e2e.yml`）中拆分为三条测试旅程运行，每条各使用一次全新安装和一台独立运行器（`cli_kills`、`handoff_kills`、`git_hold_kills`）；推送 `wine2e-install/**` 分支即可按需触发运行。当变更分类器（`scripts/ci/classify_changes.py`）触发 `e2e_upgrade` 通道（即更新路径上的任意文件发生变更）时，PR 必须通过这两套真实更新测试套件；当触发 `e2e_desktop_update` 时，则必须通过桌面端更新套件；否则这些套件将被跳过并视为通过。更新路径依赖的模块列表是动态推导而非人工记忆的：`tests/ci/test_update_ci_routing.py` 会读取更新入口点导入的所有模块（以及它们运行的所有构建脚本），若其中任一项既未配置路由也未声明为共享枢纽（shared hub），测试就会失败；同时它还会通过真实的工作流文件重放真实分类器的输出，确保已启用的通道总能正确路由至对应的任务。相关文档：[macOS 应用包更新](macos-bundle-updates.md)。