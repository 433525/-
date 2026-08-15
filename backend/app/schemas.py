from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=100)


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    parent_id: int | None = None
    leader: str = Field(default="", max_length=50)


class DepartmentUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    leader: str = Field(default="", max_length=50)


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    full_name: str = Field(min_length=1, max_length=50)
    email: str = Field(default="", max_length=120)
    password: str = Field(min_length=8, max_length=100)
    department_id: int
    role_ids: list[int] = Field(default_factory=list)


class UserUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=50)
    email: str = Field(default="", max_length=120)
    department_id: int
    is_active: bool = True
    role_ids: list[int] = Field(default_factory=list)


class RoleCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    description: str = Field(default="", max_length=200)
    permission_ids: list[int] = Field(default_factory=list)


class RoleUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    description: str = Field(default="", max_length=200)
    permission_ids: list[int] = Field(default_factory=list)


class PermissionView(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    resource: str
    action: str

