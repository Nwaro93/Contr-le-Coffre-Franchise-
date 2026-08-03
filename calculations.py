VALEURS_ROULEAUX = {
    "2 EUR": 50.0,
    "1 EUR": 25.0,
    "0.50 EUR": 20.0,
    "0.20 EUR": 8.0,
    "0.10 EUR": 4.0,
    "0.05 EUR": 2.5,
    "0.02 EUR": 1.0,
    "0.01 EUR": 0.5,
}

VALEURS_BILLETS = {
    "100 EUR": 100,
    "50 EUR": 50,
    "20 EUR": 20,
    "10 EUR": 10,
    "5 EUR": 5,
}

VALEURS_PIECES = {
    "2 EUR": 2.0,
    "1 EUR": 1.0,
    "0.50 EUR": 0.50,
    "0.20 EUR": 0.20,
    "0.10 EUR": 0.10,
    "0.05 EUR": 0.05,
    "0.02 EUR": 0.02,
    "0.01 EUR": 0.01,
}


def calc_billets(quantites):
    return sum(
        quantites.get(denomination, 0) * valeur
        for denomination, valeur in VALEURS_BILLETS.items()
    )


def calc_rouleaux(quantites):
    return sum(
        quantites.get(denomination, 0) * valeur
        for denomination, valeur in VALEURS_ROULEAUX.items()
    )


def calc_pieces(quantites):
    return sum(
        quantites.get(denomination, 0) * valeur
        for denomination, valeur in VALEURS_PIECES.items()
    )
