from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app.database import reset_db
from backend.app.main import app


@pytest.fixture()
def client(tmp_path: Path):
    reset_db(tmp_path / "test.db")
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, username: str, password: str) -> dict:
    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_login_and_me_never_expose_password(client: TestClient):
    headers = login(client, "admin", "Admin@123")
    response = client.get("/api/auth/me", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert body["username"] == "admin"
    assert "password" not in body
    assert "password_hash" not in body
    assert "user:write" in body["permissions"]


def test_invalid_login_is_rejected(client: TestClient):
    response = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "wrong-password"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "用户名或密码错误"


def test_employee_cannot_access_user_api(client: TestClient):
    headers = login(client, "employee", "Employee@123")
    response = client.get("/api/users", headers=headers)
    assert response.status_code == 403
    assert "user:read" in response.json()["detail"]


def test_manager_can_read_but_cannot_write_roles(client: TestClient):
    headers = login(client, "manager", "Manager@123")
    assert client.get("/api/departments", headers=headers).status_code == 200
    response = client.post(
        "/api/roles",
        headers=headers,
        json={"name": "临时角色", "description": "", "permission_ids": []},
    )
    assert response.status_code == 403


def test_department_delete_has_business_constraint(client: TestClient):
    headers = login(client, "admin", "Admin@123")
    response = client.delete("/api/departments/1", headers=headers)
    assert response.status_code == 400
    assert "子部门" in response.json()["detail"]


def test_admin_can_create_user_and_role(client: TestClient):
    headers = login(client, "admin", "Admin@123")
    create_user_response = client.post(
        "/api/users",
        headers=headers,
        json={
            "username": "new-user",
            "full_name": "新成员",
            "email": "new@example.com",
            "password": "NewUser@123",
            "department_id": 2,
            "role_ids": [3],
        },
    )
    assert create_user_response.status_code == 201
    user = create_user_response.json()
    assert user["username"] == "new-user"
    assert "password_hash" not in user
    assert user["roles"][0]["name"] == "普通员工"

    role_response = client.post(
        "/api/roles",
        headers=headers,
        json={
            "name": "报表查看员",
            "description": "只查看工作台",
            "permission_ids": [1],
        },
    )
    assert role_response.status_code == 201
    assert role_response.json()["permissions"][0]["code"] == "dashboard:read"
