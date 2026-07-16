"""Trích xuất text từ file PDF / DOCX / TXT / MD."""
import io
import logging

import fitz  # PyMuPDF
import pytesseract
from docx import Document as DocxDocument
from PIL import Image

logger = logging.getLogger(__name__)

# Dưới ngưỡng này (ký tự/trang, trung bình) coi như PDF scan -> chuyển sang OCR
MIN_CHARS_PER_PAGE = 30


def extract_text(data: bytes, file_name: str) -> str:
    ext = file_name.lower().rsplit(".", 1)[-1]
    if ext == "pdf":
        return _extract_pdf(data)
    if ext in ("docx", "doc"):
        return _extract_docx(data)
    # txt / md
    return data.decode("utf-8", errors="ignore")


def _extract_pdf(data: bytes) -> str:
    with fitz.open(stream=data, filetype="pdf") as doc:
        pages = [page.get_text("text") for page in doc]
        text = "\n\n".join(pages)
        # PDF scan/ảnh: lớp text rỗng hoặc gần rỗng -> OCR từng trang
        if len(text.strip()) < MIN_CHARS_PER_PAGE * len(doc):
            logger.info("PDF không có lớp text (%d ký tự/%d trang) — chuyển sang OCR", len(text.strip()), len(doc))
            text = _ocr_pdf(doc)
    return text


def _ocr_pdf(doc: fitz.Document) -> str:
    pages = []
    for i, page in enumerate(doc):
        pix = page.get_pixmap(dpi=200)
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        pages.append(pytesseract.image_to_string(img, lang="vie+eng"))
        logger.info("OCR trang %d/%d", i + 1, len(doc))
    return "\n\n".join(pages)


def _extract_docx(data: bytes) -> str:
    doc = DocxDocument(io.BytesIO(data))
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text.strip() for cell in row.cells))
    return "\n".join(parts)
