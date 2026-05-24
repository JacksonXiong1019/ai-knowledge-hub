import os
import tempfile
import unittest

import app


class KnowledgeHubTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        os.environ["AI_KB_DB_PATH"] = os.path.join(self.temp_dir.name, "test.db")
        app.init_db(seed=False)

    def tearDown(self) -> None:
        os.environ.pop("AI_KB_DB_PATH", None)
        self.temp_dir.cleanup()

    def test_extract_knowledge_fields(self) -> None:
        preview = app.extract_knowledge_fields(
            "审批制度需要包含生效时间、责任人、变更记录和 FAQ 说明。", file_name="policy.txt"
        )
        self.assertTrue(preview["title"])
        self.assertEqual(preview["source_type"], "document")
        self.assertIn("审批", preview["content"])

    def test_create_and_search_knowledge(self) -> None:
        item = app.create_knowledge(
            {
                "title": "采购流程 FAQ",
                "category": "业务流程",
                "tags": ["采购", "FAQ"],
                "status": "available",
                "summary": "回答采购流程的高频问题。",
                "content": "采购流程需要先发起申请，再进行预算校验和审批流转。",
            }
        )
        result = app.search_knowledge(query="采购流程", only_available=True)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["id"], item["id"])

    def test_answer_question_returns_sources(self) -> None:
        app.create_knowledge(
            {
                "title": "知识治理规则",
                "category": "知识治理",
                "tags": ["知识库", "标签"],
                "status": "available",
                "summary": "知识需要具备标签和摘要。",
                "content": "知识治理要求条目具备标签、摘要、状态和引用来源。",
            }
        )
        result = app.answer_question("知识治理应该关注什么？")
        self.assertIn("answer", result)
        self.assertTrue(result["sources"])


if __name__ == "__main__":
    unittest.main()
