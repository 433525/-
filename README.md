# 企业组织架构与 RBAC 权限管理系统

这是 AI 通识课第三次作业的 AI Coding 项目案例，依据第六天课件第 7.8 节实现“基于 RBAC 模式的企业级组织架构和权限管理”的可运行 MVP。

## 功能

- JWT 登录
- 组织/部门树管理
- 用户管理和角色分配
- 角色与权限管理
- 前端菜单权限控制
- 后端接口权限校验
- SQLite 自动初始化

## 启动

在项目根目录执行：

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn backend.app.main:app --reload
```

浏览器访问 `http://127.0.0.1:8000`。

## 演示账号

| 用户名 | 密码 | 角色 |
| --- | --- | --- |
| admin | Admin@123 | 超级管理员 |
| manager | Manager@123 | 部门管理员 |
| employee | Employee@123 | 普通员工 |

## 测试

```powershell
python -m pytest -q
```

## 项目文档

- [项目规格](spec.md)
- [技术设计](design.md)
- [实施任务](tasks.md)
- [开发博客](docs/blog.md)

## 课程范围说明

课件明确提出后端可选 Python/Java、数据库可选 MySQL/SQLite、前端可选 Vue3/H5/CSS/TS。本项目选择 Python + SQLite + HTML5/CSS3/JavaScript，以降低本地依赖并突出 SDD/TDD 和 RBAC 核心逻辑。

Redis、MySQL 生产部署、多租户、真实审计日志和云端部署不在本次 MVP 范围内，不能将本项目描述为生产级系统。
