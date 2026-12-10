#!/usr/bin/env python3
"""Offline tests for the 1Password project runner; never invoke real op."""

import importlib.util
import importlib.machinery
import os
import json
import io
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_loader(
    "project_secrets",
    importlib.machinery.SourceFileLoader("project_secrets", str(ROOT / "scripts/project-secrets")),
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class ProjectSecretsTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.project = Path(self.temp.name) / "app"
        self.project.mkdir()
        self.refs = self.project / "secrets.refs"
        self.refs.write_text("TOKEN=op://Development/demo/TOKEN\n", encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_check_accepts_reference_file(self):
        self.assertEqual(
            MODULE.read_refs(self.project),
            (b"TOKEN=op://Development/demo/TOKEN\n", [("TOKEN", "Development", "demo")]),
        )

    def test_rejects_plaintext_without_leaking_value(self):
        marker = "PRIVATE-CANARY-DO-NOT-PRINT"
        self.refs.write_text(f"TOKEN={marker}\n", encoding="utf-8")
        with self.assertRaises(MODULE.RefError) as raised:
            MODULE.read_refs(self.project)
        self.assertNotIn(marker, str(raised.exception))

    def test_rejects_duplicate_variable(self):
        self.refs.write_text("TOKEN=op://Development/demo/TOKEN\nTOKEN=op://Development/demo/TOKEN2\n", encoding="utf-8")
        with self.assertRaises(MODULE.RefError):
            MODULE.read_refs(self.project)

    def test_rejects_onepassword_variable_expansion(self):
        self.refs.write_text("TOKEN=op://Development/demo/${OTHER}\n", encoding="utf-8")
        with self.assertRaises(MODULE.RefError) as raised:
            MODULE.read_refs(self.project)
        self.assertNotIn("${OTHER}", str(raised.exception))

    def test_rejects_symlink_refs(self):
        target = Path(self.temp.name) / "outside"
        target.write_text("TOKEN=op://Development/demo/TOKEN\n", encoding="utf-8")
        self.refs.unlink()
        self.refs.symlink_to(target)
        with self.assertRaises(MODULE.RefError):
            MODULE.read_refs(self.project)

    def test_rejects_shell_and_environment_dumper(self):
        for command in (["bash", "-c", "env"], ["printenv"], ["codex"]):
            self.assertFalse(MODULE.safe_command(list(command)))
        self.assertTrue(MODULE.safe_command(["./server", "--port", "8080"]))
        self.assertFalse(MODULE.safe_command(["mise", "env", "-p"]))
        self.assertFalse(MODULE.safe_command(["mise", "exec", "--", "bash", "-c", "env"]))
        self.assertFalse(MODULE.safe_command(["mise", "exec", "--", "npm", "run", "dev", "|", "cat"]))
        self.assertFalse(MODULE.safe_command(["mise", "exec", "--", "node", "-p", "process.env"]))
        self.assertTrue(MODULE.safe_command(["mise", "exec", "--", "npm", "run", "dev"]))

    def test_confirmation_fails_closed_without_terminal(self):
        with patch.object(MODULE.sys, "stdin", io.StringIO("yes\n")):
            self.assertFalse(MODULE.confirm_access([("TOKEN", "Development", "demo")], ["npm", "run", "dev"]))

    def test_declined_confirmation_never_looks_up_or_runs_op(self):
        with patch.object(MODULE, "confirm_access", return_value=False), patch.object(MODULE.shutil, "which") as which:
            self.assertEqual(MODULE.main([str(self.project), "--", "npm", "run", "dev"]), 2)
        which.assert_not_called()

    def test_fake_op_gets_validated_snapshot_after_source_replacement(self):
        fake_bin = Path(self.temp.name) / "bin"
        fake_bin.mkdir()
        log = Path(self.temp.name) / "op-log.json"
        fake_op = fake_bin / "op"
        fake_op.write_text(
            f"#!{sys.executable}\n"
            "import json, os, sys\n"
            "from pathlib import Path\n"
            "refs = Path(sys.argv[sys.argv.index('--env-file') + 1])\n"
            f"with open({str(log)!r}, 'w') as out:\n"
            " json.dump({'argv':sys.argv[1:], 'cwd':os.getcwd(), 'refs':refs.read_text(), 'mode':refs.stat().st_mode & 0o777, 'path':str(refs), 'inherited_reference': 'INHERITED_OP_REFERENCE' in os.environ}, out)\n"
            "sys.exit(7)\n",
            encoding="utf-8",
        )
        fake_op.chmod(fake_op.stat().st_mode | stat.S_IXUSR)

        original_safe_command = MODULE.safe_command

        def replace_source_then_check(command):
            self.refs.write_text("TOKEN=op://Development/replaced/TOKEN\n", encoding="utf-8")
            return original_safe_command(command)

        with patch.dict(os.environ, {"PATH": str(fake_bin), "INHERITED_OP_REFERENCE": "op://vault/item/field"}):
            with patch.object(MODULE, "safe_command", side_effect=replace_source_then_check), patch.object(MODULE, "confirm_access", return_value=True):
                result = MODULE.main([str(self.project), "--", "npm", "run", "dev"])
        self.assertEqual(result, 7)
        seen = json.loads(log.read_text(encoding="utf-8"))
        self.assertEqual(seen["argv"][:3], ["run", "--env-file", seen["path"]])
        self.assertEqual(seen["argv"][3:], ["--", "npm", "run", "dev"])
        self.assertEqual(seen["cwd"], str(self.project.resolve()))
        self.assertEqual(seen["refs"], "TOKEN=op://Development/demo/TOKEN\n")
        self.assertEqual(seen["mode"], 0o600)
        self.assertFalse(seen["inherited_reference"])
        self.assertFalse(Path(seen["path"]).exists())


if __name__ == "__main__":
    unittest.main()
