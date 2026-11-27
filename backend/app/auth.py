"""账号体系：密码哈希（PBKDF2）+ 登录 token（HMAC 签名，无额外依赖）。"""
import base64
import hashlib
import hmac
import os
import secrets
import time

_ITERATIONS = 200_000
_TOKEN_DAYS = 30


def _secret() -> str:
    return os.getenv("SESSION_SECRET", "dev-secret-change-me")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS)
    return f"{salt}${h.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt, h = stored.split("$")
        calc = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), _ITERATIONS)
        return hmac.compare_digest(calc.hex(), h)
    except Exception:
        return False


def create_token(user_id: int) -> str:
    exp = int(time.time()) + _TOKEN_DAYS * 24 * 3600
    payload = f"{user_id}.{exp}".encode()
    sig = hmac.new(_secret().encode(), payload, hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(payload).decode() + "." + sig


def verify_token(token: str):
    try:
        data, sig = token.rsplit(".", 1)
        payload = base64.urlsafe_b64decode(data.encode())
        expected = hmac.new(_secret().encode(), payload, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, sig):
            return None
        user_id, exp = payload.decode().split(".")
        if int(exp) < time.time():
            return None
        return int(user_id)
    except Exception:
        return None
