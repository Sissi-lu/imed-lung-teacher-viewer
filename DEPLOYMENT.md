# 70服务器部署

访问：http://172.18.36.70:9070/

应用账号：luxiaoxi。应用目录：`/home/luxiaoxi/apps/lung-lab`。

只读数据根目录：`/data5/zhangzhixuan/Med3DVLM/data`。

病例关联：Pulm数字目录名对应Excel Sheet3的L列序号；M列为检查号，P/Q列分别为影像所见和诊断意见。B203 结构化报告和答案读取 `derived/lung_form_v4/B203_结节与出题适合度.xlsx` 的「病灶清单」。只使用病例号相同且 SEG 路径与实际分割文件一致的行。缺失 B203 匹配时仍可加载影像和原报告。

使用Python现有numpy和标准库，无需GPU。使用现有标签，尚未接入模型。只允许UI静态资源与特定病例API，不提供数据目录浏览和任意路径读取。新版本要求账号登录；普通用户自行注册，管理员通过 `account_store.py` 创建。部署时使用 `--user-data-root` 指定运行账号可写、位于静态资源目录外的持久化目录，创建管理员时使用同一参数。账号及上传目录需备份，原临床数据仍只读。

服务采用用户级systemd，已启用linger，退出SSH后持续运行，开机启动，异常退出重启。

```bash
systemctl --user status lung-lab.service
systemctl --user restart lung-lab.service
systemctl --user stop lung-lab.service
journalctl --user -u lung-lab.service -n 50 --no-pager
```

配置：`~/.config/systemd/user/lung-lab.service`，此部署使用 9070，代码默认端口为 18765。数据根目录可通过启动参数 `--data-root` 或环境变量 `DATA_ROOT` 配置。将 `teaching-grading-policy.js` 与 B203 出题表放在同一目录。若数据目录迁移，需确保出题表中的 SEG 路径仍指向实际文件。Excel映射在服务启动时读取；更新Excel后重启服务。CT/标签按需加载，启动页不预下载CT。标签要求单层三维unsigned char NRRD且与CT空间网格匹配；不支持的格式提示未叠加。通用病例未做显示方向标准化，因此不显示未经验证的方向字母。

B203 结构化报告按目标行的字段展示。三维、多层分割格式、在线模型与高并发优化属于后续功能。

已验证：服务器端30/6/216三个病例的CT与mask解压长度、报告关联；从客户端访问HTTP接口成功。浏览器启动页可读到服务器病例入口，部署后浏览器自动交互反复超时，尚未完成服务器网页中病例切换的端到端视觉验证。
