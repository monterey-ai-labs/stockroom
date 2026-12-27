import tempfile
import unittest
from pathlib import Path

from stockroom import connect, study, unpack


class LocalWorkflow(unittest.TestCase):
    def test_published_dates_and_nulls(self):
        with tempfile.TemporaryDirectory() as dest:
            data = Path(dest) / "prices.csv"
            data.write_text(
                "id,signal,start,end,entry,exit_return\nA,2019-09-30,2019-12-31,2020-03-31,true,0.1\nA,2019-12-31,2020-03-31,2020-06-30,true,0.2\n"
            )
            facts = Path(dest) / "facts.csv"
            facts.write_text(
                "id,known_on,novel_field\nA,2019-09-30,12\nA,2019-10-01,30\n"
            )
            db = connect(data, [facts])
            self.assertEqual(
                db.execute("SELECT novel_field FROM market ORDER BY start").fetchall(),
                [(12,), (30,)],
            )
            self.assertAlmostEqual(study(db, "novel_field = 12", 0)[1][3], 0.32)
            self.assertEqual(
                study(db, "novel_field = 30", 0)[0][0].isoformat(), "2020-03-31"
            )
            db.close()
            facts.write_text(
                "id,known_on,novel_field\nA,2019-09-30,12\nA,2019-09-30,30\n"
            )
            with self.assertRaises(ValueError):
                connect(data, [facts])

    def test_sample(self):
        with tempfile.TemporaryDirectory() as dest:
            file = Path(dest) / "stocks.parquet"
            unpack(file)
            db = connect(file)
            rows = study(
                db,
                "ceo_gender='male' AND ceo_age_at_founding<24 AND employees>80 AND sector='Technology' AND cash/market_cap > .10",
            )
            self.assertEqual(sum(row[1] == 3 for row in rows), 18)
            self.assertEqual(sum(row[1] == 24 for row in rows), 12)
            db.close()


if __name__ == "__main__":
    unittest.main()
