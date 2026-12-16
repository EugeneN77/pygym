"""Turn an uploaded CV (PDF, DOCX, TXT/MD) into plain text."""

from __future__ import annotations

import io

MAX_CV_BYTES = 10 * 1024 * 1024


class CVError(ValueError):
    pass


def extract_text(filename: str, data: bytes) -> str:
    if not data:
        raise CVError("The uploaded file is empty.")
    if len(data) > MAX_CV_BYTES:
        raise CVError("The CV is larger than 10 MB.")

    name = (filename or "").lower()
    if name.endswith(".pdf") or data[:5] == b"%PDF-":
        text = _pdf(data)
    elif name.endswith(".docx"):
        text = _docx(data)
    elif name.endswith((".txt", ".md", ".text")):
        text = data.decode("utf-8", errors="replace")
    else:
        raise CVError("Unsupported file type. Upload a PDF, DOCX or TXT file.")

    text = "\n".join(line.rstrip() for line in text.splitlines())
    text = "\n".join(p for p in text.split("\n\n\n") if p.strip())
    if len(text.strip()) < 50:
        raise CVError(
            "Could not read enough text from the CV. If it is a scanned PDF, export it as a text PDF or DOCX."
        )
    return text.strip()


def _pdf(data: bytes) -> str:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        return "\n".join(page.extract_text() or "" for page in reader.pages)
    except Exception as e:  # pypdf raises many different types
        raise CVError(f"Could not read the PDF: {e}") from e


def _docx(data: bytes) -> str:
    import docx

    try:
        d = docx.Document(io.BytesIO(data))
    except Exception as e:
        raise CVError(f"Could not read the DOCX: {e}") from e
    parts = [p.text for p in d.paragraphs]
    for table in d.tables:
        for row in table.rows:
            parts.append(" | ".join(cell.text for cell in row.cells))
    return "\n".join(parts)
