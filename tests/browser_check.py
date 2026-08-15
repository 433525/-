from pathlib import Path

from playwright.sync_api import sync_playwright


BASE_URL = "http://127.0.0.1:8000"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
SCREENSHOT_DIR = Path("screenshots")


def login(page, username: str, password: str) -> None:
    page.goto(BASE_URL)
    page.wait_for_load_state("networkidle")
    page.locator("#username").fill(username)
    page.locator("#password").fill(password)
    page.get_by_role("button", name="进入工作台").click()
    page.locator("#page-title").wait_for()


def main() -> None:
    SCREENSHOT_DIR.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            headless=True,
            executable_path=EDGE,
        )
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        login(page, "admin", "Admin@123")
        assert page.locator("#page-title").inner_text() == "工作台"
        assert page.get_by_role("button", name="用户管理").count() == 1
        assert page.get_by_role("button", name="角色权限").count() == 1
        page.screenshot(path=str(SCREENSHOT_DIR / "admin-dashboard.png"), full_page=True)

        page.get_by_role("button", name="组织架构").click()
        page.locator("text=技术研发部").wait_for()
        assert page.locator("text=技术研发部").count() >= 1

        page.get_by_role("button", name="退出").click()
        login(page, "employee", "Employee@123")
        assert page.get_by_role("button", name="用户管理").count() == 0
        assert page.get_by_role("button", name="角色权限").count() == 0
        page.screenshot(path=str(SCREENSHOT_DIR / "employee-dashboard.png"), full_page=True)

        mobile = browser.new_page(viewport={"width": 390, "height": 844})
        login(mobile, "admin", "Admin@123")
        assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        mobile.screenshot(path=str(SCREENSHOT_DIR / "mobile-dashboard.png"), full_page=True)
        mobile.close()
        browser.close()
    print("browser_check: PASS")


if __name__ == "__main__":
    main()
