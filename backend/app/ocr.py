"""图片 OCR（文字提取），基于 RapidOCR（onnxruntime，中英文）。"""
import os
import tempfile

_engine = None


def _get_engine():
    global _engine
    if _engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _engine = RapidOCR()
    return _engine


def image_to_text(data: bytes) -> str:
    """把图片字节转成文字（首次调用会加载模型，稍慢）。"""
    if not data:
        return ""
    fd, tmp = tempfile.mkstemp(suffix=".png")
    with os.fdopen(fd, "wb") as f:
        f.write(data)
    try:
        result, _ = _get_engine()(tmp)
    finally:
        os.unlink(tmp)
    if not result:
        return ""
    lines = []
    for item in result:
        txt = item[1] if isinstance(item, (list, tuple)) and len(item) >= 2 else ""
        if txt:
            lines.append(txt)
    return "\n".join(lines)
