import unittest
from types import SimpleNamespace

from knowledge_core.retrieval import APIError, rank_chunks, retrieve


class SnapshotBounds(unittest.TestCase):
    def test_embeddings(self):
        row = dict(id="c", title="stock", content="local", embedding_id="test", embedding="[1,2]")
        for value in ([], [[0, 0]], [[float("inf"), 1]], [[0, True]], [[1, 2, 3]]):
            with self.assertRaises(APIError):
                rank_chunks("stock", [row], SimpleNamespace(embedding_id="test", embed=lambda _: value))

    def test_native_graph(self):
        row = dict(id="c", document_id="d", revision=1, title="guide", content="text", source_uri="test")
        edge = dict(id="x", chunk_id="c", source="A", target="B", quote="text", relation="links")

        def paths(nodes, ref):
            return retrieve("A", [row], [edge], "graph", ["A"], 1, 1,
                            paths_override=[dict(nodes=nodes, edges=[ref])])[1]

        result = paths(["A", "B"], dict(edge, quote="wrong"))
        self.assertEqual(result[0]["edges"][0]["quote"], "text")
        with self.assertRaises(APIError):
            paths(["A", "C"], edge)
        with self.assertRaises(APIError):
            paths(["A", "B"], dict(edge, id="unscoped"))
