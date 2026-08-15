# 技术设计说明

## 1. 技术选择

- 后端：Python 3.11+、FastAPI、Uvicorn
- 数据库：SQLite，使用 Python 标准库 `sqlite3`
- 认证：JWT，使用 PyJWT
- 密码：bcrypt
- 前端：HTML5、CSS3、原生 JavaScript
- 测试：pytest、FastAPI TestClient

选择原生前端而不是引入大型构建链，是为了让课程项目在本地可以用最少依赖启动，同时保留前后端目录分离和 HTTP API 契约。前端使用浏览器原生能力，后续可以平滑迁移到 Vue3。

## 2. 目录结构

```text
backend/
  app/
    main.py          # API 和静态页面入口
    database.py      # SQLite 初始化、种子数据和连接
    security.py      # 密码哈希、JWT、权限依赖
    schemas.py       # 请求和响应模型
    services.py      # 组织、用户、角色、权限业务逻辑
frontend/
  index.html
  app.js
  styles.css
tests/
  test_api.py
docs/
  blog.md
```

## 3. 数据模型

```text
departments(id, name, parent_id, leader, created_at)
users(id, username, full_name, email, password_hash, department_id, is_active, created_at)
roles(id, name, description)
permissions(id, code, name, resource, action)
user_roles(user_id, role_id)
role_permissions(role_id, permission_id)
```

外键启用级联删除关联表；部门和用户使用受限删除，由业务层先检查子部门和用户。

## 4. 认证与授权

1. `/api/auth/login` 校验用户名、密码和启用状态。
2. 签发包含 `sub` 用户 ID、`username` 和过期时间的 JWT。
3. 受保护接口通过 `Authorization: Bearer <token>` 读取当前用户。
4. `require_permission(code)` 查询用户的角色权限并校验权限码。
5. 前端只负责根据 `/api/auth/me` 返回的权限渲染菜单，后端负责真实拦截。

## 5. API 约定

成功响应直接返回对象或数组；失败响应统一为：

```json
{
  "detail": "可读的错误说明"
}
```

主要接口：

| 方法 | 路径 | 权限 |
| --- | --- | --- |
| POST | `/api/auth/login` | 公开 |
| GET | `/api/auth/me` | 登录 |
| GET | `/api/dashboard` | `dashboard:read` |
| GET/POST/PUT/DELETE | `/api/departments` | `department:read/write` |
| GET/POST/PUT/DELETE | `/api/users` | `user:read/write` |
| GET/POST/PUT/DELETE | `/api/roles` | `role:read/write` |
| GET | `/api/permissions` | `permission:read` |
| PUT | `/api/roles/{id}/permissions` | `permission:write` |

## 6. 前端设计

页面采用“运营控制台”布局：左侧深色导航、顶部身份栏、右侧内容工作区。颜色使用墨黑、暖白、青绿色和琥珀色，区分导航、成功状态和提醒状态；不使用装饰性营销组件。

主要视图：

- 登录页
- 工作台
- 组织架构
- 用户管理
- 角色权限

页面通过原生 `fetch` 调用 API，使用 `localStorage` 保存 JWT。新增和编辑操作使用同一个可复用弹窗表单。

## 7. 测试策略

- 单元级：密码哈希和权限判断
- API 集成级：登录、角色限制、部门删除约束、用户密码脱敏
- 浏览器级：登录、菜单显示、组织页面加载、移动端无横向溢出

