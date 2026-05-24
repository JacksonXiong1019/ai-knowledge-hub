from __future__ import annotations

import argparse
import base64
import datetime as dt
import html
import io
import json
import mimetypes
import os
import re
import sqlite3
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parent
STATIC_DIR = PROJECT_ROOT / "static"
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "knowledge.db"

STATUS_OPTIONS = {"available", "unavailable", "draft"}
MEDIA_TYPES = {"text", "image", "table", "mixed"}
IMAGE_SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}

TAG_KEYWORDS = [
    "AI",
    "Agent",
    "Prompt",
    "RAG",
    "API",
    "知识库",
    "知识管理",
    "知识治理",
    "文档导入",
    "自动提炼",
    "工作流",
    "标签",
    "检索",
    "语义搜索",
    "审批",
    "采购",
    "人事",
    "财务",
    "法务",
    "安全",
    "隐私",
    "合规",
    "SOP",
    "FAQ",
    "多模态",
    "表格",
    "图片",
]

CHINESE_STOP_PHRASES = {
    "我们",
    "他们",
    "这个",
    "那个",
    "可以",
    "需要",
    "支持",
    "通过",
    "以及",
    "为了",
    "一个",
    "一种",
    "内容",
    "方式",
    "能力",
    "平台",
    "用户",
    "企业",
    "基础",
    "要求",
    "项目",
    "方案",
}

ENGLISH_STOPWORDS = {
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "from",
    "into",
    "your",
    "have",
    "will",
    "are",
    "not",
    "can",
    "use",
    "used",
}

CATEGORY_RULES = [
    ("安全合规", ("合规", "隐私", "安全", "audit", "compliance")),
    ("AI 应用", ("agent", "prompt", "rag", "llm", "api", "知识消费")),
    ("业务流程", ("审批", "采购", "财务", "人事", "制度", "sop", "流程")),
    ("知识治理", ("知识库", "知识管理", "标签", "分类", "检索", "治理")),
    ("多模态资料", ("图片", "表格", "多模态", "图像", "巡检")),
]


def get_db_path() -> Path:
    return Path(os.environ.get("AI_KB_DB_PATH", str(DEFAULT_DB_PATH)))


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).astimezone().isoformat(timespec="seconds")


def unique_preserve_order(values: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for value in values:
        item = value.strip()
        if not item:
            continue
        marker = item.lower()
        if marker in seen:
            continue
        seen.add(marker)
        result.append(item)
    return result


def compact_text(text: str, keep_lines: bool = False) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if keep_lines:
        lines = [re.sub(r"\s+", " ", line).strip() for line in text.splitlines()]
        return "\n".join(line for line in lines if line)
    return re.sub(r"\s+", " ", text).strip()


def split_sentences(text: str) -> list[str]:
    normalized = compact_text(text)
    if not normalized:
        return []
    parts = re.split(r"(?<=[。！？!?；;.!])\s+|\n+", normalized)
    return [part.strip() for part in parts if part.strip()]


def build_summary(text: str, max_sentences: int = 3, max_chars: int = 220) -> str:
    sentences = split_sentences(text)
    if not sentences:
        return ""
    summary = " ".join(sentences[:max_sentences]).strip()
    if len(summary) <= max_chars:
        return summary
    return summary[: max_chars - 1].rstrip() + "…"


def normalize_tags(raw_tags: object) -> list[str]:
    if raw_tags is None:
        return []
    if isinstance(raw_tags, str):
        parts = re.split(r"[，,、;/\s]+", raw_tags)
    elif isinstance(raw_tags, (list, tuple)):
        parts = [str(item).strip() for item in raw_tags]
    else:
        parts = [str(raw_tags).strip()]
    cleaned = [part for part in parts if part]
    return unique_preserve_order(cleaned)


def extract_candidate_tags(text: str, title: str = "", limit: int = 6) -> list[str]:
    corpus = f"{title}\n{text}"
    corpus_lower = corpus.lower()
    collected: list[str] = []

    for keyword in TAG_KEYWORDS:
        if keyword.lower() in corpus_lower:
            collected.append(keyword)

    english_counts: dict[str, int] = {}
    for word in re.findall(r"[A-Za-z][A-Za-z0-9+#/\-]{2,20}", corpus):
        lowered = word.lower()
        if lowered in ENGLISH_STOPWORDS:
            continue
        english_counts[lowered] = english_counts.get(lowered, 0) + 1
    for word, _count in sorted(english_counts.items(), key=lambda item: (-item[1], item[0])):
        collected.append(word.upper() if word.isupper() else word)

    chinese_counts: dict[str, int] = {}
    for phrase in re.findall(r"[\u4e00-\u9fff]{2,8}", corpus):
        if phrase in CHINESE_STOP_PHRASES:
            continue
        if any(stop in phrase for stop in ("我们", "你们", "可以", "需要", "通过")):
            continue
        chinese_counts[phrase] = chinese_counts.get(phrase, 0) + 1
    for phrase, count in sorted(chinese_counts.items(), key=lambda item: (-item[1], -len(item[0]))):
        if count < 2 and phrase not in title:
            continue
        collected.append(phrase)

    return unique_preserve_order(collected)[:limit]


def infer_category(title: str, text: str, tags: list[str]) -> str:
    corpus = f"{title}\n{text}\n{' '.join(tags)}".lower()
    for category, markers in CATEGORY_RULES:
        if any(marker.lower() in corpus for marker in markers):
            return category
    return "通用知识"


def infer_media_type(file_name: str = "", content: str = "", attachment_url: str = "") -> str:
    suffix = Path(file_name).suffix.lower()
    if suffix in IMAGE_SUFFIXES:
        return "image"

    has_image = any(token in content.lower() for token in ("<img", ".png", ".jpg", ".jpeg", ".gif"))
    has_attachment_image = Path(attachment_url).suffix.lower() in IMAGE_SUFFIXES if attachment_url else False
    has_table = "|" in content or "\t" in content or "表格" in content

    if (has_image or has_attachment_image) and has_table:
        return "mixed"
    if has_image or has_attachment_image:
        return "image" if len(content.strip()) < 60 else "mixed"
    if has_table:
        return "table"
    return "text"


def build_quality_score(content: str, summary: str, tags: list[str]) -> float:
    score = 0.0
    score += min(len(content) / 18, 50)
    score += min(len(summary) / 8, 20)
    score += min(len(tags) * 6, 24)
    if len(content) > 160 and summary:
        score += 6
    return round(min(score, 100.0), 1)


def derive_title(text: str, file_name: str = "") -> str:
    for line in text.splitlines():
        candidate = line.strip(" -\t")
        if 4 <= len(candidate) <= 32:
            return candidate[:32]
    if file_name:
        return Path(file_name).stem[:32]
    return "未命名知识条目"


def extract_text_from_docx_bytes(binary: bytes) -> str:
    with zipfile.ZipFile(io.BytesIO(binary)) as archive:
        raw_xml = archive.read("word/document.xml").decode("utf-8", "ignore")
    raw_xml = raw_xml.replace("</w:p>", "\n").replace("</w:tr>", "\n")
    raw_xml = re.sub(r"<w:tab[^>]*/>", "\t", raw_xml)
    raw_xml = re.sub(r"<[^>]+>", "", raw_xml)
    return compact_text(html.unescape(raw_xml), keep_lines=True)


def decode_text_bytes(binary: bytes) -> str:
    for encoding in ("utf-8", "utf-8-sig", "gb18030", "big5", "latin-1"):
        try:
            return binary.decode(encoding)
        except UnicodeDecodeError:
            continue
    return binary.decode("utf-8", "ignore")


def extract_content_from_upload(file_name: str, encoded_content: str) -> str:
    binary = base64.b64decode(encoded_content.encode("utf-8"))
    if file_name.lower().endswith(".docx"):
        return extract_text_from_docx_bytes(binary)
    return compact_text(decode_text_bytes(binary), keep_lines=True)


def extract_knowledge_fields(content: str, file_name: str = "", title_hint: str = "") -> dict[str, object]:
    cleaned_content = compact_text(content, keep_lines=True)
    title = title_hint.strip() or derive_title(cleaned_content, file_name)
    tags = extract_candidate_tags(cleaned_content, title=title)
    category = infer_category(title, cleaned_content, tags)
    summary = build_summary(cleaned_content)
    media_type = infer_media_type(file_name=file_name, content=cleaned_content)
    return {
        "title": title,
        "category": category,
        "tags": tags,
        "status": "available",
        "content": cleaned_content,
        "summary": summary,
        "source_type": "document" if file_name else "manual",
        "source_name": file_name,
        "media_type": media_type,
        "attachment_url": "",
        "quality_score": build_quality_score(cleaned_content, summary, tags),
    }


def get_connection() -> sqlite3.Connection:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(db_path)
    connection.row_factory = sqlite3.Row
    return connection


def serialize_item(row: sqlite3.Row) -> dict[str, object]:
    payload = dict(row)
    payload["tags"] = json.loads(payload["tags"] or "[]")
    return payload


def seed_demo_data(connection: sqlite3.Connection) -> None:
    seeds = [
        {
            "title": "企业知识库条目治理规范",
            "category": "知识治理",
            "tags": ["知识库", "知识治理", "标签", "检索"],
            "status": "available",
            "content": (
                "知识条目应围绕稳定复用的信息资产建立，优先沉淀 SOP、FAQ、制度说明与项目复盘。"
                "每条知识至少包含标题、摘要、正文、标签、状态和责任边界。"
                "检索层应同时支持关键词、标签筛选与可追溯引用，避免知识只存不活。"
            ),
            "summary": "围绕可复用的信息资产沉淀知识条目，要求具备摘要、标签、状态与可追溯引用能力。",
            "source_type": "manual",
            "source_name": "seed",
            "media_type": "text",
            "attachment_url": "",
        },
        {
            "title": "专家 Agent 回答链路设计",
            "category": "AI 应用",
            "tags": ["Agent", "RAG", "Prompt", "API"],
            "status": "available",
            "content": (
                "专家 Agent 的基础链路包括问题改写、知识检索、证据整理、答案生成与引用回传。"
                "当外部 LLM 不可用时，系统仍需基于检索结果输出结构化回答，保证演示可用。"
                "回答内容应尽量展示来源条目，降低幻觉风险。"
            ),
            "summary": "回答链路由检索、证据整理、生成与引用组成，并要求在无外部模型时仍可稳定工作。",
            "source_type": "manual",
            "source_name": "seed",
            "media_type": "text",
            "attachment_url": "",
        },
        {
            "title": "审批与制度文档导入 SOP",
            "category": "业务流程",
            "tags": ["文档导入", "审批", "SOP", "流程"],
            "status": "available",
            "content": (
                "文档导入时应先抽取正文，再自动生成标题、摘要、标签与类别建议。"
                "导入后的知识条目默认为可用状态，但高风险内容需要人工校验。"
                "当内容存在版本差异时，建议保留历史条目并通过标签区分。"
            ),
            "summary": "文档导入流程需要自动抽取结构化元数据，并为高风险内容保留人工校验环节。",
            "source_type": "document",
            "source_name": "seed",
            "media_type": "text",
            "attachment_url": "",
        },
        {
            "title": "安全与合规知识启用规则",
            "category": "安全合规",
            "tags": ["合规", "安全", "隐私", "审计"],
            "status": "available",
            "content": (
                "涉及隐私、安全或财务制度的知识条目上线前需经过责任人复核。"
                "对外部 Agent 开放时应返回摘要与引用，不直接暴露敏感原文。"
                "知识使用记录需要可追踪，用于后续热度分析和审计复盘。"
            ),
            "summary": "敏感知识上线前需复核，并在消费侧保留引用与使用日志，满足审计需要。",
            "source_type": "manual",
            "source_name": "seed",
            "media_type": "text",
            "attachment_url": "",
        },
        {
            "title": "多模态知识录入样例：职场巡检说明",
            "category": "多模态资料",
            "tags": ["多模态", "图片", "表格", "巡检"],
            "status": "draft",
            "content": (
                "该类知识可录入图片链接、表格说明和结论摘要。"
                "例如：会议室巡检结果图配套说明中，需要同时记录设备状态、问题定位和整改建议。"
                "在当前 Demo 中，多模态资料以图片链接和文字说明方式管理。"
            ),
            "summary": "多模态知识以图片链接、表格说明与摘要组合管理，适合巡检与场景说明类内容。",
            "source_type": "manual",
            "source_name": "seed",
            "media_type": "mixed",
            "attachment_url": "https://example.com/inspection.png",
        },
    ]

    timestamp = now_iso()
    for item in seeds:
        tags = item["tags"]
        summary = item["summary"]
        content = item["content"]
        connection.execute(
            """
            INSERT INTO knowledge (
                title, category, tags, status, content, summary, source_type, source_name,
                media_type, attachment_url, created_at, updated_at, last_used_at,
                usage_count, search_hits, chat_hits, quality_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)
            """,
            (
                item["title"],
                item["category"],
                json.dumps(tags, ensure_ascii=False),
                item["status"],
                content,
                summary,
                item["source_type"],
                item["source_name"],
                item["media_type"],
                item["attachment_url"],
                timestamp,
                timestamp,
                "",
                build_quality_score(content, summary, tags),
            ),
        )


def init_db(seed: bool = True) -> None:
    with get_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS knowledge (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                tags TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'available',
                content TEXT NOT NULL,
                summary TEXT NOT NULL DEFAULT '',
                source_type TEXT NOT NULL DEFAULT 'manual',
                source_name TEXT NOT NULL DEFAULT '',
                media_type TEXT NOT NULL DEFAULT 'text',
                attachment_url TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_used_at TEXT NOT NULL DEFAULT '',
                usage_count INTEGER NOT NULL DEFAULT 0,
                search_hits INTEGER NOT NULL DEFAULT 0,
                chat_hits INTEGER NOT NULL DEFAULT 0,
                quality_score REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS usage_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                knowledge_id INTEGER NOT NULL,
                event_type TEXT NOT NULL,
                query TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (knowledge_id) REFERENCES knowledge(id)
            );
            """
        )
        row = connection.execute("SELECT COUNT(*) AS count FROM knowledge").fetchone()
        if seed and row and row["count"] == 0:
            seed_demo_data(connection)
        connection.commit()


def get_knowledge_item(knowledge_id: int, connection: sqlite3.Connection | None = None) -> dict[str, object] | None:
    owns_connection = connection is None
    connection = connection or get_connection()
    try:
        row = connection.execute("SELECT * FROM knowledge WHERE id = ?", (knowledge_id,)).fetchone()
        return serialize_item(row) if row else None
    finally:
        if owns_connection:
            connection.close()


def prepare_knowledge_payload(payload: dict[str, object], existing: dict[str, object] | None = None) -> dict[str, object]:
    existing = existing or {}
    title = str(payload.get("title") or existing.get("title") or "").strip()
    content = compact_text(str(payload.get("content") or existing.get("content") or ""), keep_lines=True)
    if not title:
        raise ValueError("标题不能为空")
    if not content:
        raise ValueError("正文不能为空")

    tags = normalize_tags(payload.get("tags", existing.get("tags", [])))
    summary = compact_text(str(payload.get("summary") or existing.get("summary") or ""))
    if not summary:
        summary = build_summary(content)

    status = str(payload.get("status") or existing.get("status") or "available").strip().lower()
    if status not in STATUS_OPTIONS:
        status = "available"

    source_type = str(payload.get("source_type") or existing.get("source_type") or "manual").strip() or "manual"
    source_name = str(payload.get("source_name") or existing.get("source_name") or "").strip()
    attachment_url = str(payload.get("attachment_url") or existing.get("attachment_url") or "").strip()
    category = str(payload.get("category") or existing.get("category") or "").strip()
    if not category:
        category = infer_category(title, content, tags)

    media_type = str(payload.get("media_type") or existing.get("media_type") or "").strip().lower()
    if media_type not in MEDIA_TYPES:
        media_type = infer_media_type(file_name=source_name, content=content, attachment_url=attachment_url)

    created_at = str(existing.get("created_at") or now_iso())
    return {
        "title": title,
        "category": category,
        "tags": tags,
        "status": status,
        "content": content,
        "summary": summary,
        "source_type": source_type,
        "source_name": source_name,
        "media_type": media_type,
        "attachment_url": attachment_url,
        "created_at": created_at,
        "updated_at": now_iso(),
        "quality_score": build_quality_score(content, summary, tags),
        "usage_count": int(existing.get("usage_count", 0)),
        "search_hits": int(existing.get("search_hits", 0)),
        "chat_hits": int(existing.get("chat_hits", 0)),
        "last_used_at": str(existing.get("last_used_at", "")),
    }


def create_knowledge(payload: dict[str, object]) -> dict[str, object]:
    prepared = prepare_knowledge_payload(payload)
    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO knowledge (
                title, category, tags, status, content, summary, source_type, source_name,
                media_type, attachment_url, created_at, updated_at, last_used_at,
                usage_count, search_hits, chat_hits, quality_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                prepared["title"],
                prepared["category"],
                json.dumps(prepared["tags"], ensure_ascii=False),
                prepared["status"],
                prepared["content"],
                prepared["summary"],
                prepared["source_type"],
                prepared["source_name"],
                prepared["media_type"],
                prepared["attachment_url"],
                prepared["created_at"],
                prepared["updated_at"],
                prepared["last_used_at"],
                prepared["usage_count"],
                prepared["search_hits"],
                prepared["chat_hits"],
                prepared["quality_score"],
            ),
        )
        connection.commit()
        return get_knowledge_item(int(cursor.lastrowid), connection=connection) or {}


def update_knowledge(knowledge_id: int, payload: dict[str, object]) -> dict[str, object]:
    with get_connection() as connection:
        existing = get_knowledge_item(knowledge_id, connection=connection)
        if not existing:
            raise KeyError("知识条目不存在")
        prepared = prepare_knowledge_payload(payload, existing=existing)
        connection.execute(
            """
            UPDATE knowledge
            SET title = ?, category = ?, tags = ?, status = ?, content = ?, summary = ?,
                source_type = ?, source_name = ?, media_type = ?, attachment_url = ?,
                created_at = ?, updated_at = ?, last_used_at = ?, usage_count = ?,
                search_hits = ?, chat_hits = ?, quality_score = ?
            WHERE id = ?
            """,
            (
                prepared["title"],
                prepared["category"],
                json.dumps(prepared["tags"], ensure_ascii=False),
                prepared["status"],
                prepared["content"],
                prepared["summary"],
                prepared["source_type"],
                prepared["source_name"],
                prepared["media_type"],
                prepared["attachment_url"],
                prepared["created_at"],
                prepared["updated_at"],
                prepared["last_used_at"],
                prepared["usage_count"],
                prepared["search_hits"],
                prepared["chat_hits"],
                prepared["quality_score"],
                knowledge_id,
            ),
        )
        connection.commit()
        return get_knowledge_item(knowledge_id, connection=connection) or {}


def delete_knowledge(knowledge_id: int) -> None:
    with get_connection() as connection:
        connection.execute("DELETE FROM usage_events WHERE knowledge_id = ?", (knowledge_id,))
        connection.execute("DELETE FROM knowledge WHERE id = ?", (knowledge_id,))
        connection.commit()


def query_terms(query: str) -> list[str]:
    normalized = query.strip().lower()
    if not normalized:
        return []

    terms = [normalized]
    for token in re.split(r"[\s,，;；]+", normalized):
        if token and token not in terms:
            terms.append(token)

    simplified = re.sub(
        r"(请问|请|如何|怎么|怎样|应该|需要|可以|一下|什么|哪些|是否|有关|关于|基于|帮我|总结|核心|要点|介绍)",
        " ",
        normalized,
    )
    for token in re.findall(r"[\u4e00-\u9fff]{2,8}", simplified):
        if token not in terms:
            terms.append(token)
    for token in re.findall(r"[a-z][a-z0-9+#/\-]{1,20}", simplified):
        if token not in terms:
            terms.append(token)

    compact = re.sub(r"[^\u4e00-\u9fff]", "", simplified)
    if 2 <= len(compact) <= 12:
        for size in range(2, min(5, len(compact)) + 1):
            for start in range(0, len(compact) - size + 1):
                token = compact[start : start + size]
                if token not in terms:
                    terms.append(token)
    return terms


def calculate_match_score(item: dict[str, object], query: str) -> float:
    terms = query_terms(query)
    if not terms:
        return 1.0

    title = str(item["title"]).lower()
    summary = str(item["summary"]).lower()
    content = str(item["content"]).lower()
    tags = " ".join(item["tags"]).lower()

    score = 0.0
    for term in terms:
        if term in title:
            score += 8
        if term in tags:
            score += 6
        if term in summary:
            score += 4
        count = content.count(term)
        if count:
            score += min(count, 6) * 1.6
    return round(score, 2)


def search_knowledge(
    query: str = "",
    status: str = "",
    category: str = "",
    tag: str = "",
    only_available: bool = False,
) -> list[dict[str, object]]:
    with get_connection() as connection:
        rows = [serialize_item(row) for row in connection.execute("SELECT * FROM knowledge").fetchall()]

    status = status.lower().strip()
    tag = tag.strip().lower()
    category = category.strip()

    filtered: list[dict[str, object]] = []
    for item in rows:
        if only_available and item["status"] != "available":
            continue
        if status and item["status"] != status:
            continue
        if category and item["category"] != category:
            continue
        if tag and tag not in [candidate.lower() for candidate in item["tags"]]:
            continue
        match_score = calculate_match_score(item, query)
        if query and match_score <= 0:
            continue
        item["match_score"] = match_score
        filtered.append(item)

    filtered.sort(
        key=lambda item: (
            float(item.get("match_score", 0)),
            int(item.get("usage_count", 0)),
            str(item.get("updated_at", "")),
        ),
        reverse=True,
    )
    return filtered


def record_usage(knowledge_ids: list[int], event_type: str, query: str = "") -> None:
    if not knowledge_ids:
        return

    unique_ids = []
    seen = set()
    for knowledge_id in knowledge_ids:
        if knowledge_id in seen:
            continue
        unique_ids.append(knowledge_id)
        seen.add(knowledge_id)

    timestamp = now_iso()
    with get_connection() as connection:
        for knowledge_id in unique_ids:
            connection.execute(
                """
                INSERT INTO usage_events (knowledge_id, event_type, query, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (knowledge_id, event_type, query, timestamp),
            )
            if event_type == "chat":
                connection.execute(
                    """
                    UPDATE knowledge
                    SET usage_count = usage_count + 1,
                        chat_hits = chat_hits + 1,
                        last_used_at = ?
                    WHERE id = ?
                    """,
                    (timestamp, knowledge_id),
                )
            elif event_type == "search":
                connection.execute(
                    """
                    UPDATE knowledge
                    SET usage_count = usage_count + 1,
                        search_hits = search_hits + 1,
                        last_used_at = ?
                    WHERE id = ?
                    """,
                    (timestamp, knowledge_id),
                )
            else:
                connection.execute(
                    """
                    UPDATE knowledge
                    SET usage_count = usage_count + 1,
                        last_used_at = ?
                    WHERE id = ?
                    """,
                    (timestamp, knowledge_id),
                )
        connection.commit()


def get_ai_config() -> dict[str, object]:
    base_url = os.environ.get("AI_BASE_URL", "").strip()
    api_key = os.environ.get("AI_API_KEY", "").strip()
    model = os.environ.get("AI_MODEL", "").strip() or "gpt-4.1-mini"
    enabled = bool(base_url and api_key)
    return {
        "enabled": enabled,
        "mode": "llm+grounded" if enabled else "grounded-template",
        "model": model,
        "base_url": base_url,
    }


def build_context_block(items: list[dict[str, object]]) -> str:
    blocks = []
    for index, item in enumerate(items, start=1):
        excerpt = str(item["content"])[:500]
        block = (
            f"[{index}] {item['title']}\n"
            f"分类：{item['category']}\n"
            f"标签：{', '.join(item['tags'])}\n"
            f"摘要：{item['summary']}\n"
            f"正文摘录：{excerpt}"
        )
        blocks.append(block)
    return "\n\n".join(blocks)


def call_openai_compatible(question: str, sources: list[dict[str, object]]) -> str | None:
    config = get_ai_config()
    if not config["enabled"]:
        return None

    endpoint = str(config["base_url"]).rstrip("/") + "/chat/completions"
    prompt = (
        "你是一名企业知识库专家 Agent。请严格基于给定知识回答，"
        "优先输出结论、执行建议和可追溯依据；如果知识不足，明确说明缺口。\n\n"
        f"问题：{question}\n\n"
        f"知识上下文：\n{build_context_block(sources)}"
    )
    payload = {
        "model": config["model"],
        "temperature": 0.2,
        "messages": [
            {
                "role": "system",
                "content": "你必须基于知识上下文回答，并避免编造未提供的制度细节。",
            },
            {"role": "user", "content": prompt},
        ],
    }
    request = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {os.environ.get('AI_API_KEY', '').strip()}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            result = json.loads(response.read().decode("utf-8"))
            return result["choices"][0]["message"]["content"].strip()
    except (urllib.error.URLError, KeyError, IndexError, json.JSONDecodeError):
        return None


def build_grounded_answer(question: str, sources: list[dict[str, object]]) -> str:
    if not sources:
        return (
            "当前知识库里没有命中可直接回答该问题的条目。"
            "建议先补充相关制度、SOP 或 FAQ，再通过导入或手动录入沉淀进平台。"
        )

    lines = ["基于当前知识库，我建议这样理解和执行："]
    for index, item in enumerate(sources[:3], start=1):
        lines.append(f"{index}. {item['title']}：{item['summary']}")

    lines.append("")
    lines.append("可追溯依据：")
    for item in sources[:4]:
        lines.append(f"- {item['title']}（{item['category']} / 标签：{', '.join(item['tags'])}）")

    lines.append("")
    lines.append(f"问题聚焦：{question}")
    return "\n".join(lines)


def build_insight_candidate(question: str, answer: str, sources: list[dict[str, object]]) -> dict[str, object]:
    tags = ["对话沉淀", "Agent"] + [tag for item in sources for tag in item["tags"][:2]]
    title = f"对话沉淀：{question[:18]}"
    content = (
        f"问题：{question}\n\n"
        f"回答：{answer}\n\n"
        f"参考条目：{', '.join(item['title'] for item in sources) or '暂无'}"
    )
    normalized_tags = unique_preserve_order(tags)[:6]
    summary = build_summary(content)
    return {
        "title": title,
        "category": "对话洞察",
        "tags": normalized_tags,
        "status": "draft",
        "content": content,
        "summary": summary,
        "source_type": "insight",
        "source_name": "chat-session",
        "media_type": "text",
        "attachment_url": "",
        "quality_score": build_quality_score(content, summary, normalized_tags),
    }


def answer_question(question: str) -> dict[str, object]:
    query = question.strip()
    if not query:
        raise ValueError("问题不能为空")

    ranked = search_knowledge(query=query, only_available=True)
    sources = ranked[:4]
    llm_answer = call_openai_compatible(query, sources)
    answer = llm_answer or build_grounded_answer(query, sources)
    record_usage([int(item["id"]) for item in sources], event_type="chat", query=query)

    return {
        "question": query,
        "answer": answer,
        "mode": get_ai_config()["mode"],
        "sources": sources,
        "insight_candidate": build_insight_candidate(query, answer, sources),
    }


def build_dashboard_data() -> dict[str, object]:
    with get_connection() as connection:
        rows = [serialize_item(row) for row in connection.execute("SELECT * FROM knowledge").fetchall()]
        event_rows = connection.execute(
            "SELECT knowledge_id, event_type, query, created_at FROM usage_events ORDER BY created_at DESC"
        ).fetchall()

    total_usage = sum(int(item["usage_count"]) for item in rows)
    category_counts: dict[str, int] = {}
    source_counts: dict[str, int] = {}
    tag_counts: dict[str, int] = {}
    for item in rows:
        category_counts[item["category"]] = category_counts.get(item["category"], 0) + 1
        source_counts[item["source_type"]] = source_counts.get(item["source_type"], 0) + 1
        for tag in item["tags"]:
            tag_counts[tag] = tag_counts.get(tag, 0) + 1

    today = dt.date.today()
    trend = []
    counts_by_day: dict[str, int] = {}
    for event_row in event_rows:
        day = str(event_row["created_at"])[:10]
        counts_by_day[day] = counts_by_day.get(day, 0) + 1
    for offset in range(6, -1, -1):
        day = today - dt.timedelta(days=offset)
        label = day.isoformat()
        trend.append({"day": label, "count": counts_by_day.get(label, 0)})

    hot_items = sorted(rows, key=lambda item: (int(item["usage_count"]), int(item["chat_hits"])), reverse=True)[:5]
    recent_items = sorted(rows, key=lambda item: str(item["updated_at"]), reverse=True)[:5]
    category_distribution = [
        {"label": category, "count": count}
        for category, count in sorted(category_counts.items(), key=lambda item: (-item[1], item[0]))
    ]
    source_distribution = [
        {"label": source, "count": count}
        for source, count in sorted(source_counts.items(), key=lambda item: (-item[1], item[0]))
    ]
    top_tags = [
        {"label": tag, "count": count}
        for tag, count in sorted(tag_counts.items(), key=lambda item: (-item[1], item[0]))[:8]
    ]

    return {
        "stats": {
            "total": len(rows),
            "available": sum(1 for item in rows if item["status"] == "available"),
            "unavailable": sum(1 for item in rows if item["status"] == "unavailable"),
            "draft": sum(1 for item in rows if item["status"] == "draft"),
            "imported": sum(1 for item in rows if item["source_type"] == "document"),
            "categories": len(category_counts),
            "total_usage": total_usage,
            "ai_mode": get_ai_config()["mode"],
        },
        "hot_items": hot_items,
        "recent_items": recent_items,
        "category_distribution": category_distribution,
        "source_distribution": source_distribution,
        "top_tags": top_tags,
        "usage_trend": trend,
    }


class KnowledgeRequestHandler(BaseHTTPRequestHandler):
    server_version = "AIKnowledgeHub/1.0"

    def log_message(self, format: str, *args: object) -> None:
        return

    def send_json(self, status: int, payload: dict[str, object]) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_not_found(self) -> None:
        self.send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": "资源不存在"})

    def read_json_body(self) -> dict[str, object]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def serve_static(self, path: str) -> None:
        relative_path = path.strip("/") or "index.html"
        target = (STATIC_DIR / relative_path).resolve()
        if STATIC_DIR.resolve() not in target.parents and target != STATIC_DIR.resolve():
            self.send_not_found()
            return
        if not target.exists() or not target.is_file():
            self.send_not_found()
            return
        content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", f"{content_type}; charset=utf-8" if content_type.startswith("text/") else content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            self.send_json(HTTPStatus.OK, {"ok": True, "message": "healthy"})
            return
        if path == "/api/config":
            self.send_json(HTTPStatus.OK, {"ok": True, "config": get_ai_config()})
            return
        if path == "/api/dashboard":
            self.send_json(HTTPStatus.OK, {"ok": True, "data": build_dashboard_data()})
            return
        if path == "/api/knowledge":
            items = search_knowledge(
                query=query.get("query", [""])[0],
                status=query.get("status", [""])[0],
                category=query.get("category", [""])[0],
                tag=query.get("tag", [""])[0],
            )
            self.send_json(HTTPStatus.OK, {"ok": True, "items": items})
            return

        match = re.fullmatch(r"/api/knowledge/(\d+)", path)
        if match:
            item = get_knowledge_item(int(match.group(1)))
            if not item:
                self.send_not_found()
                return
            self.send_json(HTTPStatus.OK, {"ok": True, "item": item})
            return

        if path == "/" or path.startswith("/app") or path in {"/index.html", "/styles.css", "/app.js"}:
            self.serve_static("index.html" if path == "/" else path.lstrip("/"))
            return

        self.serve_static(path.lstrip("/"))

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            payload = self.read_json_body()
        except json.JSONDecodeError:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "请求体不是合法 JSON"})
            return

        try:
            if path == "/api/knowledge":
                item = create_knowledge(payload)
                self.send_json(HTTPStatus.CREATED, {"ok": True, "item": item})
                return

            if path == "/api/knowledge/extract":
                content = str(payload.get("content") or "")
                file_name = str(payload.get("file_name") or "")
                title_hint = str(payload.get("title") or "")
                preview = extract_knowledge_fields(content=content, file_name=file_name, title_hint=title_hint)
                self.send_json(HTTPStatus.OK, {"ok": True, "preview": preview})
                return

            if path == "/api/knowledge/import":
                file_name = str(payload.get("file_name") or "")
                encoded_content = str(payload.get("encoded_content") or "")
                if not file_name or not encoded_content:
                    raise ValueError("导入文件名和内容不能为空")
                content = extract_content_from_upload(file_name=file_name, encoded_content=encoded_content)
                preview = extract_knowledge_fields(content=content, file_name=file_name)
                if bool(payload.get("commit")):
                    item = create_knowledge(preview)
                    self.send_json(HTTPStatus.CREATED, {"ok": True, "preview": preview, "item": item})
                else:
                    self.send_json(HTTPStatus.OK, {"ok": True, "preview": preview})
                return

            if path == "/api/chat":
                result = answer_question(str(payload.get("question") or ""))
                self.send_json(HTTPStatus.OK, {"ok": True, "data": result})
                return

            if path == "/api/insights":
                data = dict(payload)
                data.setdefault("status", "draft")
                data.setdefault("source_type", "insight")
                item = create_knowledge(data)
                self.send_json(HTTPStatus.CREATED, {"ok": True, "item": item})
                return

            if path == "/api/skill/query":
                result = answer_question(str(payload.get("question") or ""))
                self.send_json(
                    HTTPStatus.OK,
                    {
                        "ok": True,
                        "answer": result["answer"],
                        "mode": result["mode"],
                        "sources": result["sources"],
                    },
                )
                return

            match = re.fullmatch(r"/api/knowledge/(\d+)/track", path)
            if match:
                knowledge_id = int(match.group(1))
                event_type = str(payload.get("event_type") or "view").strip().lower() or "view"
                record_usage([knowledge_id], event_type=event_type, query=str(payload.get("query") or ""))
                item = get_knowledge_item(knowledge_id)
                self.send_json(HTTPStatus.OK, {"ok": True, "item": item})
                return
        except KeyError as error:
            self.send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": str(error)})
            return
        except ValueError as error:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(error)})
            return
        except (zipfile.BadZipFile, base64.binascii.Error):
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "导入文件内容无法解析"})
            return

        self.send_not_found()

    def do_PUT(self) -> None:
        match = re.fullmatch(r"/api/knowledge/(\d+)", urllib.parse.urlparse(self.path).path)
        if not match:
            self.send_not_found()
            return
        try:
            payload = self.read_json_body()
            item = update_knowledge(int(match.group(1)), payload)
            self.send_json(HTTPStatus.OK, {"ok": True, "item": item})
        except json.JSONDecodeError:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "请求体不是合法 JSON"})
        except KeyError as error:
            self.send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": str(error)})
        except ValueError as error:
            self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": str(error)})

    def do_DELETE(self) -> None:
        match = re.fullmatch(r"/api/knowledge/(\d+)", urllib.parse.urlparse(self.path).path)
        if not match:
            self.send_not_found()
            return
        delete_knowledge(int(match.group(1)))
        self.send_json(HTTPStatus.OK, {"ok": True})


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="AI 知识库管理平台 Demo")
    parser.add_argument("--host", default="127.0.0.1", help="服务监听地址")
    parser.add_argument("--port", default=8000, type=int, help="服务端口")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    init_db(seed=True)
    server = ThreadingHTTPServer((args.host, args.port), KnowledgeRequestHandler)
    print(f"AI 知识库管理平台已启动：http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
