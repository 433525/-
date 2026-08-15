import sqlite3

from .database import get_connection, hash_password, utc_now
from .security import get_user_roles_and_permissions


def row_dict(row: sqlite3.Row | None) -> dict | None:
    return dict(row) if row else None


def department_tree() -> list[dict]:
    with get_connection() as connection:
        rows = [
            dict(row)
            for row in connection.execute(
                """
                SELECT d.id, d.name, d.parent_id, d.leader, d.created_at,
                       COUNT(u.id) AS user_count
                FROM departments d
                LEFT JOIN users u ON u.department_id = d.id
                GROUP BY d.id
                ORDER BY d.parent_id IS NOT NULL, d.id
                """
            ).fetchall()
        ]
    by_parent: dict[int | None, list[dict]] = {}
    for item in rows:
        item["children"] = []
        by_parent.setdefault(item["parent_id"], []).append(item)
    for item in rows:
        if item["parent_id"] in by_parent:
            parent = next(
                (candidate for candidate in rows if candidate["id"] == item["parent_id"]),
                None,
            )
            if parent:
                parent["children"].append(item)
    return by_parent.get(None, [])


def all_departments() -> list[dict]:
    with get_connection() as connection:
        return [
            dict(row)
            for row in connection.execute(
                """
                SELECT d.id, d.name, d.parent_id, d.leader,
                       COUNT(u.id) AS user_count
                FROM departments d
                LEFT JOIN users u ON u.department_id = d.id
                GROUP BY d.id
                ORDER BY d.id
                """
            ).fetchall()
        ]


def create_department(data: dict) -> dict:
    with get_connection() as connection:
        if data["parent_id"] is not None and not connection.execute(
            "SELECT 1 FROM departments WHERE id = ?", (data["parent_id"],)
        ).fetchone():
            raise ValueError("上级部门不存在")
        cursor = connection.execute(
            "INSERT INTO departments (name, parent_id, leader, created_at) VALUES (?, ?, ?, ?)",
            (data["name"], data["parent_id"], data["leader"], utc_now()),
        )
        return dict(
            connection.execute(
                "SELECT id, name, parent_id, leader, 0 AS user_count FROM departments WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
        )


def update_department(department_id: int, data: dict) -> dict:
    with get_connection() as connection:
        cursor = connection.execute(
            "UPDATE departments SET name = ?, leader = ? WHERE id = ?",
            (data["name"], data["leader"], department_id),
        )
        if cursor.rowcount == 0:
            raise LookupError("部门不存在")
        return dict(
            connection.execute(
                """
                SELECT d.id, d.name, d.parent_id, d.leader, COUNT(u.id) AS user_count
                FROM departments d LEFT JOIN users u ON u.department_id = d.id
                WHERE d.id = ? GROUP BY d.id
                """,
                (department_id,),
            ).fetchone()
        )


def delete_department(department_id: int) -> None:
    with get_connection() as connection:
        department = connection.execute(
            "SELECT id FROM departments WHERE id = ?", (department_id,)
        ).fetchone()
        if not department:
            raise LookupError("部门不存在")
        if connection.execute(
            "SELECT 1 FROM departments WHERE parent_id = ? LIMIT 1", (department_id,)
        ).fetchone():
            raise ValueError("部门下存在子部门，不能删除")
        if connection.execute(
            "SELECT 1 FROM users WHERE department_id = ? LIMIT 1", (department_id,)
        ).fetchone():
            raise ValueError("部门下存在用户，不能删除")
        connection.execute("DELETE FROM departments WHERE id = ?", (department_id,))


def user_list() -> list[dict]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT u.id, u.username, u.full_name, u.email, u.department_id,
                   d.name AS department_name, u.is_active, u.created_at
            FROM users u
            LEFT JOIN departments d ON d.id = u.department_id
            ORDER BY u.id
            """
        ).fetchall()
        result = []
        for row in rows:
            user = dict(row)
            user["roles"], _ = get_user_roles_and_permissions(user["id"])
            result.append(user)
        return result


def get_user(user_id: int) -> dict | None:
    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT u.id, u.username, u.full_name, u.email, u.department_id,
                   d.name AS department_name, u.is_active, u.created_at
            FROM users u LEFT JOIN departments d ON d.id = u.department_id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
    if not row:
        return None
    user = dict(row)
    user["roles"], user["permissions"] = get_user_roles_and_permissions(user_id)
    return user


def ensure_department(connection: sqlite3.Connection, department_id: int) -> None:
    if not connection.execute(
        "SELECT 1 FROM departments WHERE id = ?", (department_id,)
    ).fetchone():
        raise ValueError("所属部门不存在")


def ensure_roles(connection: sqlite3.Connection, role_ids: list[int]) -> None:
    if not role_ids:
        return
    marks = ",".join("?" for _ in role_ids)
    count = connection.execute(
        f"SELECT COUNT(*) AS count FROM roles WHERE id IN ({marks})", role_ids
    ).fetchone()["count"]
    if count != len(set(role_ids)):
        raise ValueError("存在不存在的角色")


def replace_user_roles(connection: sqlite3.Connection, user_id: int, role_ids: list[int]) -> None:
    connection.execute("DELETE FROM user_roles WHERE user_id = ?", (user_id,))
    connection.executemany(
        "INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)",
        [(user_id, role_id) for role_id in set(role_ids)],
    )


def create_user(data: dict) -> dict:
    with get_connection() as connection:
        ensure_department(connection, data["department_id"])
        ensure_roles(connection, data["role_ids"])
        try:
            cursor = connection.execute(
                """
                INSERT INTO users
                (username, full_name, email, password_hash, department_id, is_active, created_at)
                VALUES (?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    data["username"],
                    data["full_name"],
                    data["email"],
                    hash_password(data["password"]),
                    data["department_id"],
                    utc_now(),
                ),
            )
        except sqlite3.IntegrityError as exc:
            raise ValueError("用户名已存在") from exc
        replace_user_roles(connection, cursor.lastrowid, data["role_ids"])
    return get_user(cursor.lastrowid)


def update_user(user_id: int, data: dict) -> dict:
    with get_connection() as connection:
        ensure_department(connection, data["department_id"])
        ensure_roles(connection, data["role_ids"])
        cursor = connection.execute(
            """
            UPDATE users
            SET full_name = ?, email = ?, department_id = ?, is_active = ?
            WHERE id = ?
            """,
            (
                data["full_name"],
                data["email"],
                data["department_id"],
                int(data["is_active"]),
                user_id,
            ),
        )
        if cursor.rowcount == 0:
            raise LookupError("用户不存在")
        replace_user_roles(connection, user_id, data["role_ids"])
    return get_user(user_id)


def delete_user(user_id: int) -> None:
    with get_connection() as connection:
        cursor = connection.execute("DELETE FROM users WHERE id = ?", (user_id,))
        if cursor.rowcount == 0:
            raise LookupError("用户不存在")


def role_list() -> list[dict]:
    with get_connection() as connection:
        roles = [
            dict(row)
            for row in connection.execute(
                "SELECT id, name, description FROM roles ORDER BY id"
            ).fetchall()
        ]
        for role in roles:
            role["user_count"] = connection.execute(
                "SELECT COUNT(*) AS count FROM user_roles WHERE role_id = ?",
                (role["id"],),
            ).fetchone()["count"]
            role["permissions"] = [
                dict(row)
                for row in connection.execute(
                    """
                    SELECT p.id, p.code, p.name, p.resource, p.action
                    FROM permissions p
                    JOIN role_permissions rp ON rp.permission_id = p.id
                    WHERE rp.role_id = ? ORDER BY p.id
                    """,
                    (role["id"],),
                ).fetchall()
            ]
        return roles


def create_role(data: dict) -> dict:
    with get_connection() as connection:
        ensure_permissions(connection, data["permission_ids"])
        try:
            cursor = connection.execute(
                "INSERT INTO roles (name, description) VALUES (?, ?)",
                (data["name"], data["description"]),
            )
        except sqlite3.IntegrityError as exc:
            raise ValueError("角色名称已存在") from exc
        replace_role_permissions(connection, cursor.lastrowid, data["permission_ids"])
    return next(role for role in role_list() if role["id"] == cursor.lastrowid)


def update_role(role_id: int, data: dict) -> dict:
    with get_connection() as connection:
        ensure_permissions(connection, data["permission_ids"])
        cursor = connection.execute(
            "UPDATE roles SET name = ?, description = ? WHERE id = ?",
            (data["name"], data["description"], role_id),
        )
        if cursor.rowcount == 0:
            raise LookupError("角色不存在")
        replace_role_permissions(connection, role_id, data["permission_ids"])
    return next(role for role in role_list() if role["id"] == role_id)


def replace_role_permissions(
    connection: sqlite3.Connection, role_id: int, permission_ids: list[int]
) -> None:
    connection.execute("DELETE FROM role_permissions WHERE role_id = ?", (role_id,))
    connection.executemany(
        "INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)",
        [(role_id, permission_id) for permission_id in set(permission_ids)],
    )


def ensure_permissions(connection: sqlite3.Connection, permission_ids: list[int]) -> None:
    if not permission_ids:
        return
    marks = ",".join("?" for _ in permission_ids)
    count = connection.execute(
        f"SELECT COUNT(*) AS count FROM permissions WHERE id IN ({marks})",
        permission_ids,
    ).fetchone()["count"]
    if count != len(set(permission_ids)):
        raise ValueError("存在不存在的权限")


def delete_role(role_id: int) -> None:
    with get_connection() as connection:
        if not connection.execute(
            "SELECT 1 FROM roles WHERE id = ?", (role_id,)
        ).fetchone():
            raise LookupError("角色不存在")
        if connection.execute(
            "SELECT 1 FROM user_roles WHERE role_id = ? LIMIT 1", (role_id,)
        ).fetchone():
            raise ValueError("角色仍被用户使用，不能删除")
        connection.execute("DELETE FROM roles WHERE id = ?", (role_id,))


def permission_list() -> list[dict]:
    with get_connection() as connection:
        return [
            dict(row)
            for row in connection.execute(
                "SELECT id, code, name, resource, action FROM permissions ORDER BY id"
            ).fetchall()
        ]


def dashboard() -> dict:
    with get_connection() as connection:
        return {
            "users": connection.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"],
            "departments": connection.execute(
                "SELECT COUNT(*) AS count FROM departments"
            ).fetchone()["count"],
            "roles": connection.execute("SELECT COUNT(*) AS count FROM roles").fetchone()["count"],
            "permissions": connection.execute(
                "SELECT COUNT(*) AS count FROM permissions"
            ).fetchone()["count"],
        }
