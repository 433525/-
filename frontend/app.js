const state = {
  token: localStorage.getItem("rbac_token"),
  me: null,
  page: "dashboard",
  departments: null,
  users: [],
  roles: [],
  permissions: [],
  dashboard: null,
};

const app = document.querySelector("#app");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  }[char]));
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) logout(false);
    throw new Error(data.detail || "请求失败");
  }
  return data;
}

function can(permission) {
  return state.me?.permissions?.includes(permission);
}

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2400);
}

function renderLogin() {
  app.innerHTML = `
    <main class="login-shell">
      <section class="login-panel">
        <div class="login-intro">
          <span class="eyebrow">RBAC / AI Coding Case</span>
          <h1>让组织关系，清晰可见。</h1>
          <p>一个面向企业内部管理的轻量权限工作台。组织、用户、角色和权限在同一条可追踪的链路上协作。</p>
        </div>
        <form class="login-form" id="login-form">
          <h2>登录工作台</h2>
          <p class="hint">使用课程演示账号体验不同权限边界。</p>
          <div class="field"><label for="username">用户名</label><input id="username" name="username" required value="admin" /></div>
          <div class="field"><label for="password">密码</label><input id="password" name="password" type="password" required value="Admin@123" /></div>
          <button class="primary-btn full-btn" type="submit">进入工作台</button>
          <p class="error-msg" id="login-error"></p>
        </form>
      </section>
    </main>`;
  document.querySelector("#login-form").addEventListener("submit", handleLogin);
}

async function handleLogin(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const error = document.querySelector("#login-error");
  error.textContent = "";
  try {
    const result = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
    });
    state.token = result.access_token;
    localStorage.setItem("rbac_token", state.token);
    await loadMe();
    renderApp();
  } catch (err) {
    error.textContent = err.message;
  }
}

function logout(showMessage = true) {
  state.token = null;
  state.me = null;
  localStorage.removeItem("rbac_token");
  renderLogin();
  if (showMessage) showToast("已退出登录");
}

async function loadMe() {
  state.me = await api("/api/auth/me");
}

function renderApp() {
  const navItems = [
    ["dashboard", "◈ 工作台", "dashboard:read"],
    ["departments", "⌂ 组织架构", "department:read"],
    ["users", "♙ 用户管理", "user:read"],
    ["roles", "⚿ 角色权限", "role:read"],
  ].filter((item) => can(item[2]));
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand"><strong>鸥鹏权限台</strong><small>AI Coding / MVP</small></div>
        <nav class="nav">${navItems.map((item) => `<button data-page="${item[0]}" class="${state.page === item[0] ? "active" : ""}">${item[1]}</button>`).join("")}</nav>
        <div class="sidebar-note">后端权限校验已启用。菜单隐藏不等于安全边界，所有受保护接口都会再次校验。</div>
      </aside>
      <main class="main">
        <header class="topbar">
          <h1 id="page-title">工作台</h1>
          <div class="topbar-meta"><div class="identity"><strong>${escapeHtml(state.me.full_name)}</strong><span>${escapeHtml(state.me.roles.map((role) => role.name).join(" / "))}</span></div><div class="avatar">${escapeHtml(state.me.full_name.slice(0, 1))}</div><button class="logout" id="logout">退出</button></div>
        </header>
        <section class="content" id="view"></section>
      </main>
    </div>
    <div id="modal-root"></div>`;
  document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => {
    state.page = button.dataset.page;
    renderApp();
  }));
  document.querySelector("#logout").addEventListener("click", () => logout());
  renderPage().catch((err) => showToast(err.message));
}

async function renderPage() {
  const titles = { dashboard: "工作台", departments: "组织架构", users: "用户管理", roles: "角色权限" };
  document.querySelector("#page-title").textContent = titles[state.page];
  if (state.page === "dashboard") return renderDashboard();
  if (state.page === "departments") return renderDepartments();
  if (state.page === "users") return renderUsers();
  return renderRoles();
}

async function renderDashboard() {
  state.dashboard = await api("/api/dashboard");
  const departmentData = await api("/api/departments");
  document.querySelector("#view").innerHTML = `
    <div class="view-head"><div><h2>系统概览</h2><p>当前账号能看到的资源，会根据角色权限实时计算。</p></div></div>
    <div class="metrics">${[
      ["users", "用户", "名"], ["departments", "部门", "个"], ["roles", "角色", "个"], ["permissions", "权限", "项"],
    ].map(([key, label, unit]) => `<div class="metric"><span>${label}</span><strong>${state.dashboard[key]}<small>${unit}</small></strong></div>`).join("")}</div>
    <div class="workspace-grid">
      <section class="panel"><div class="panel-head"><h3>组织一览</h3><span>${departmentData.items.length} 个部门</span></div>${renderTree(departmentData.tree)}</section>
      <section class="panel"><div class="panel-head"><h3>当前身份</h3><span>权限实时生效</span></div>
        <p><strong>${escapeHtml(state.me.full_name)}</strong>，登录名 ${escapeHtml(state.me.username)}</p>
        <p class="hint">所属部门：${escapeHtml((departmentData.items.find((item) => item.id === state.me.department_id) || {}).name || "未分配")}</p>
        <div>${state.me.permissions.map((permission) => `<span class="tag">${escapeHtml(permission)}</span>`).join("")}</div>
      </section>
    </div>`;
}

function renderTree(nodes) {
  if (!nodes?.length) return "";
  return `<ul class="tree">${nodes.map((node) => `<li><div class="node"><span>${escapeHtml(node.name)}</span><small>${node.user_count} 人</small></div>${renderTree(node.children)}</li>`).join("")}</ul>`;
}

async function renderDepartments() {
  state.departments = await api("/api/departments");
  const canWrite = can("department:write");
  document.querySelector("#view").innerHTML = `
    <div class="view-head"><div><h2>组织架构</h2><p>维护公司、部门和负责人信息，删除受下属关系约束。</p></div>${canWrite ? '<button class="primary-btn" id="add-department">新增部门</button>' : ""}</div>
    <section class="panel"><div class="panel-head"><h3>部门清单</h3><span>${state.departments.items.length} 个部门</span></div>
      <div class="table-wrap"><table><thead><tr><th>部门</th><th>负责人</th><th>上级部门</th><th>成员</th><th>操作</th></tr></thead><tbody>
      ${state.departments.items.map((department) => `<tr><td><strong>${escapeHtml(department.name)}</strong></td><td>${escapeHtml(department.leader || "—")}</td><td>${escapeHtml((state.departments.items.find((item) => item.id === department.parent_id) || {}).name || "根部门")}</td><td>${department.user_count}</td><td>${canWrite ? `<div class="action-set"><button data-edit-department="${department.id}">编辑</button><button class="delete" data-delete-department="${department.id}">删除</button></div>` : "只读"}</td></tr>`).join("")}
      </tbody></table></div>
    </section>`;
  if (canWrite) {
    document.querySelector("#add-department").addEventListener("click", () => openDepartmentModal());
    document.querySelectorAll("[data-edit-department]").forEach((button) => button.addEventListener("click", () => openDepartmentModal(Number(button.dataset.editDepartment))));
    document.querySelectorAll("[data-delete-department]").forEach((button) => button.addEventListener("click", () => removeDepartment(Number(button.dataset.deleteDepartment))));
  }
}

function openDepartmentModal(id = null) {
  const item = state.departments.items.find((department) => department.id === id);
  openModal(id ? "编辑部门" : "新增部门", `
    <form id="modal-form">
      <div class="field"><label>部门名称</label><input name="name" required value="${escapeHtml(item?.name || "")}" /></div>
      <div class="field"><label>负责人</label><input name="leader" value="${escapeHtml(item?.leader || "")}" /></div>
      ${id ? "" : `<div class="field"><label>上级部门</label><select name="parent_id"><option value="">根部门</option>${state.departments.items.map((department) => `<option value="${department.id}">${escapeHtml(department.name)}</option>`).join("")}</select></div>`}
      <div class="modal-actions"><button type="button" class="ghost-btn" data-close>取消</button><button class="primary-btn">保存</button></div>
    </form>`);
  document.querySelector("#modal-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { name: form.get("name"), leader: form.get("leader") || "" };
    if (!id) payload.parent_id = form.get("parent_id") ? Number(form.get("parent_id")) : null;
    try {
      await api(id ? `/api/departments/${id}` : "/api/departments", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      closeModal(); showToast("部门已保存"); await renderDepartments();
    } catch (err) { showToast(err.message); }
  });
}

async function removeDepartment(id) {
  if (!window.confirm("确认删除这个部门吗？")) return;
  try { await api(`/api/departments/${id}`, { method: "DELETE" }); showToast("部门已删除"); await renderDepartments(); }
  catch (err) { showToast(err.message); }
}

async function renderUsers() {
  [state.users, state.departments, state.roles] = await Promise.all([api("/api/users"), api("/api/departments"), can("role:read") ? api("/api/roles") : Promise.resolve([])]);
  const canWrite = can("user:write");
  document.querySelector("#view").innerHTML = `
    <div class="view-head"><div><h2>用户管理</h2><p>用户角色决定其可见菜单和后端接口访问范围。</p></div>${canWrite ? '<button class="primary-btn" id="add-user">新增用户</button>' : ""}</div>
    <section class="panel"><div class="panel-head"><h3>用户清单</h3><span>${state.users.length} 位用户</span></div>
      <div class="table-wrap"><table><thead><tr><th>用户</th><th>邮箱</th><th>部门</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>
      ${state.users.map((user) => `<tr><td><strong>${escapeHtml(user.full_name)}</strong><br><small>${escapeHtml(user.username)}</small></td><td>${escapeHtml(user.email || "—")}</td><td>${escapeHtml(user.department_name || "—")}</td><td>${user.roles.map((role) => `<span class="tag">${escapeHtml(role.name)}</span>`).join("") || "—"}</td><td><span class="status ${user.is_active ? "on" : "off"}">${user.is_active ? "启用" : "停用"}</span></td><td>${canWrite ? `<div class="action-set"><button data-edit-user="${user.id}">编辑</button><button class="delete" data-delete-user="${user.id}">删除</button></div>` : "只读"}</td></tr>`).join("")}
      </tbody></table></div>
    </section>`;
  if (canWrite) {
    document.querySelector("#add-user").addEventListener("click", () => openUserModal());
    document.querySelectorAll("[data-edit-user]").forEach((button) => button.addEventListener("click", () => openUserModal(Number(button.dataset.editUser))));
    document.querySelectorAll("[data-delete-user]").forEach((button) => button.addEventListener("click", () => removeUser(Number(button.dataset.deleteUser))));
  }
}

function openUserModal(id = null) {
  const item = state.users.find((user) => user.id === id);
  const selectedRoles = new Set(item?.roles.map((role) => role.id) || []);
  openModal(id ? "编辑用户" : "新增用户", `
    <form id="modal-form">
      ${id ? "" : '<div class="field"><label>登录名</label><input name="username" required minlength="3" /></div>'}
      ${id ? "" : '<div class="field"><label>初始密码</label><input name="password" required minlength="8" type="password" /></div>'}
      <div class="field"><label>姓名</label><input name="full_name" required value="${escapeHtml(item?.full_name || "")}" /></div>
      <div class="field"><label>邮箱</label><input name="email" type="email" value="${escapeHtml(item?.email || "")}" /></div>
      <div class="field"><label>所属部门</label><select name="department_id" required>${state.departments.items.map((department) => `<option value="${department.id}" ${item?.department_id === department.id ? "selected" : ""}>${escapeHtml(department.name)}</option>`).join("")}</select></div>
      ${id ? `<div class="field"><label>账号状态</label><select name="is_active"><option value="1" ${item.is_active ? "selected" : ""}>启用</option><option value="0" ${!item.is_active ? "selected" : ""}>停用</option></select></div>` : ""}
      <div class="field"><label>角色</label><div class="check-grid">${state.roles.map((role) => `<label class="check"><input type="checkbox" name="role_ids" value="${role.id}" ${selectedRoles.has(role.id) ? "checked" : ""} />${escapeHtml(role.name)}</label>`).join("")}</div></div>
      <div class="modal-actions"><button type="button" class="ghost-btn" data-close>取消</button><button class="primary-btn">保存</button></div>
    </form>`);
  document.querySelector("#modal-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const role_ids = form.getAll("role_ids").map(Number);
    const payload = { full_name: form.get("full_name"), email: form.get("email") || "", department_id: Number(form.get("department_id")), role_ids };
    if (id) payload.is_active = form.get("is_active") === "1";
    else { payload.username = form.get("username"); payload.password = form.get("password"); }
    try {
      await api(id ? `/api/users/${id}` : "/api/users", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      closeModal(); showToast("用户已保存"); await renderUsers();
    } catch (err) { showToast(err.message); }
  });
}

async function removeUser(id) {
  if (!window.confirm("确认删除这个用户吗？")) return;
  try { await api(`/api/users/${id}`, { method: "DELETE" }); showToast("用户已删除"); await renderUsers(); }
  catch (err) { showToast(err.message); }
}

async function renderRoles() {
  [state.roles, state.permissions] = await Promise.all([api("/api/roles"), api("/api/permissions")]);
  const canWrite = can("role:write");
  document.querySelector("#view").innerHTML = `
    <div class="view-head"><div><h2>角色权限</h2><p>通过角色聚合权限，调整后端接口可访问范围。</p></div>${canWrite ? '<button class="primary-btn" id="add-role">新增角色</button>' : ""}</div>
    <section class="panel"><div class="panel-head"><h3>角色清单</h3><span>${state.roles.length} 个角色</span></div>
      <div class="table-wrap"><table><thead><tr><th>角色</th><th>说明</th><th>权限</th><th>使用人数</th><th>操作</th></tr></thead><tbody>
      ${state.roles.map((role) => `<tr><td><strong>${escapeHtml(role.name)}</strong></td><td>${escapeHtml(role.description || "—")}</td><td>${role.permissions.map((permission) => `<span class="tag">${escapeHtml(permission.code)}</span>`).join("") || "—"}</td><td>${role.user_count}</td><td>${canWrite ? `<div class="action-set"><button data-edit-role="${role.id}">编辑</button><button class="delete" data-delete-role="${role.id}">删除</button></div>` : "只读"}</td></tr>`).join("")}
      </tbody></table></div>
    </section>`;
  if (canWrite) {
    document.querySelector("#add-role").addEventListener("click", () => openRoleModal());
    document.querySelectorAll("[data-edit-role]").forEach((button) => button.addEventListener("click", () => openRoleModal(Number(button.dataset.editRole))));
    document.querySelectorAll("[data-delete-role]").forEach((button) => button.addEventListener("click", () => removeRole(Number(button.dataset.deleteRole))));
  }
}

function openRoleModal(id = null) {
  const item = state.roles.find((role) => role.id === id);
  const selected = new Set(item?.permissions.map((permission) => permission.id) || []);
  openModal(id ? "编辑角色" : "新增角色", `
    <form id="modal-form">
      <div class="field"><label>角色名称</label><input name="name" required value="${escapeHtml(item?.name || "")}" /></div>
      <div class="field"><label>角色说明</label><input name="description" value="${escapeHtml(item?.description || "")}" /></div>
      <div class="field"><label>权限</label><div class="check-grid">${state.permissions.map((permission) => `<label class="check"><input type="checkbox" name="permission_ids" value="${permission.id}" ${selected.has(permission.id) ? "checked" : ""} />${escapeHtml(permission.name)}</label>`).join("")}</div></div>
      <div class="modal-actions"><button type="button" class="ghost-btn" data-close>取消</button><button class="primary-btn">保存</button></div>
    </form>`);
  document.querySelector("#modal-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { name: form.get("name"), description: form.get("description") || "", permission_ids: form.getAll("permission_ids").map(Number) };
    try {
      await api(id ? `/api/roles/${id}` : "/api/roles", { method: id ? "PUT" : "POST", body: JSON.stringify(payload) });
      closeModal(); showToast("角色已保存"); await renderRoles();
    } catch (err) { showToast(err.message); }
  });
}

async function removeRole(id) {
  if (!window.confirm("确认删除这个角色吗？")) return;
  try { await api(`/api/roles/${id}`, { method: "DELETE" }); showToast("角色已删除"); await renderRoles(); }
  catch (err) { showToast(err.message); }
}

function openModal(title, content) {
  document.querySelector("#modal-root").innerHTML = `<div class="modal-backdrop"><section class="modal"><div class="modal-head"><h3>${title}</h3><button class="close" data-close aria-label="关闭">×</button></div>${content}</section></div>`;
  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closeModal));
}

function closeModal() {
  document.querySelector("#modal-root").innerHTML = "";
}

async function boot() {
  if (!state.token) return renderLogin();
  try { await loadMe(); renderApp(); }
  catch (_) { logout(false); }
}

boot();
