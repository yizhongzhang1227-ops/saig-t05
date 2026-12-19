"""Offline API contract tests. No credentials or live model required."""
import json
import os
import unittest
from unittest.mock import patch

import saig_advice as ai


class AdviceTests(unittest.TestCase):
    def test_only_public_topics(self):
        topic = next(iter(ai.TOPICS))
        invalid = [None, {}, [], {"topic": "other"}, {"topic": []},
                   {"topic": topic, "body": "user text"}, {"topic": topic, "file": "artwork"}]
        with patch.object(ai, "advise") as provider:
            for data in invalid:
                self.assertEqual(ai.reply(data)[1], 400)
            provider.assert_not_called()

    def test_offline(self):
        with patch.dict(os.environ, {"SAIG_OFFLINE": "1"}), patch.object(ai.subprocess, "run") as invoke:
            for topic in ai.TOPICS:
                self.assertEqual(ai.reply({"topic": topic})[1], 503)
            invoke.assert_not_called()

    def test_provider_and_fallback(self):
        topic = next(iter(ai.TOPICS))
        text = "请对照清单逐项核对编号，检查名称和版本差异，并交由负责人确认。"
        with patch.dict(os.environ, {"SAIG_OFFLINE": "0", "SAIG_CHAT_URL": ""}), \
             patch.object(ai.Path, "is_file", return_value=True), \
             patch.object(ai.subprocess, "run") as invoke:
            invoke.return_value.stdout = json.dumps({"model": ai.MODEL, "answer": text})
            self.assertEqual(ai.reply({"topic": topic}), ({"model": ai.MODEL, "text": text}, 200))
            payload = json.loads(invoke.call_args.kwargs["input"])
            self.assertEqual(payload["model"], "deepseek-v4.1-flash-1214")
            self.assertEqual(payload["messages"][-1]["content"], ai.TOPICS[topic][1])
            for response in [{"model": "other", "answer": text},
                             {"model": ai.MODEL, "answer": "<p>" + text + "</p>"},
                             {"model": ai.MODEL, "answer": None}, {"status": 429}]:
                invoke.return_value.stdout = json.dumps(response)
                self.assertEqual(ai.reply({"topic": topic})[1], 503)


if __name__ == "__main__":
    unittest.main()
