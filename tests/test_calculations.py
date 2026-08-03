import unittest

from calculations import calc_billets, calc_pieces, calc_rouleaux


class CalculationTests(unittest.TestCase):
    def test_calc_billets_totals_known_denominations(self):
        quantites = {
            "100 EUR": 1,
            "50 EUR": 2,
            "20 EUR": 3,
            "10 EUR": 4,
            "5 EUR": 5,
        }

        self.assertEqual(calc_billets(quantites), 325)

    def test_calc_rouleaux_uses_roll_values(self):
        quantites = {
            "2 EUR": 1,
            "1 EUR": 2,
            "0.50 EUR": 3,
            "0.20 EUR": 4,
            "0.10 EUR": 5,
            "0.05 EUR": 6,
            "0.02 EUR": 7,
            "0.01 EUR": 8,
        }

        self.assertEqual(
            calc_rouleaux(quantites),
            50 + 50 + 60 + 32 + 20 + 15 + 7 + 4,
        )

    def test_calc_pieces_uses_coin_values(self):
        quantites = {
            "2 EUR": 3,
            "1 EUR": 4,
            "0.50 EUR": 5,
            "0.20 EUR": 6,
            "0.10 EUR": 7,
            "0.05 EUR": 8,
            "0.02 EUR": 9,
            "0.01 EUR": 10,
        }

        self.assertAlmostEqual(calc_pieces(quantites), 15.08)

    def test_missing_denominations_count_as_zero(self):
        self.assertEqual(calc_billets({}), 0)
        self.assertEqual(calc_rouleaux({"2 EUR": 1}), 50)
        self.assertEqual(calc_pieces({"0.01 EUR": 1}), 0.01)


if __name__ == "__main__":
    unittest.main()
