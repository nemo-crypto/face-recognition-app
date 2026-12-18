"""Run on a dedicated Android emulator with a fresh Face Studio session."""
import uuid
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.nemocrypto.facestudio"


def shell(*args):
    return subprocess.check_output(
        ["adb", "-s", sys.argv[1], "shell", *args], timeout=12
    )


def find(label, *, tap=True):
    for _ in range(4):
        time.sleep(0.4)
        path = f"/data/local/tmp/nemo-{uuid.uuid4().hex}.xml"
        try:
            shell("uiautomator", "dump", path)
            tree = shell("cat", path)
        finally:
            shell("rm", "-f", path)
        start = tree.find(b"<?xml")
        end = tree.find(b"</hierarchy>")
        if start < 0 or end < 0:
            continue
        root = ET.fromstring(tree[start : end + len(b"</hierarchy>")])
        for el in root.iter("node"):
            if el.get("package") != PACKAGE:
                continue
            if label not in (el.get("text"), el.get("content-desc")):
                continue
            if tap:
                x, y, right, bottom = map(int, re.findall(r"\d+", el.get("bounds")))
                shell("input", "tap", str((x + right) // 2), str((y + bottom) // 2))
            print("OK", label, flush=True)
            return
    raise AssertionError(label)


if __name__ == "__main__":
    if len(sys.argv) != 2 or not re.fullmatch(r"emulator-\d+", sys.argv[1]):
        sys.exit("Usage: python3 tests/android_smoke.py emulator-5554")
    shell("am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
    for title in ["示例图","确认本次图片授权","保存登记","示例图","确认本次图片授权","开始核验"]:
        find(title)
    find("演示完成 · 未识别身份", tap=False)
    for title in ["钱包","连接演示钱包", "仅允许查看当前账户", "核对交易", "超时", "确认并离线签名"]:
        find(title)
    find("按原编号模拟查询成功回执")
    find("回执已确认", tap=False)
    find("网页")
    find("查询费率")
    find("sandbox · 25 cents", tap=False)
    find("请求签名")
    find("请求被拒绝 · 只开放 demo.status", tap=False)
