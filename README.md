# Controle Coffre Franchise

Application Streamlit pour le controle et l'audit du coffre: saisie des billets,
pieces, rouleaux, petite caisse, caissons, calcul de l'ecart et generation PDF.

## Installation locale

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

## Configuration admin

Le compte administrateur ne doit pas etre ecrit dans le code source.
Configurez-le avec Streamlit Secrets ou des variables d'environnement.

Exemple Streamlit Secrets:

```toml
[admin]
email = "admin@example.com"
password_hash = "hash_sha256_du_mot_de_passe"
```

Pour generer le hash:

```bash
python -c "import hashlib; print(hashlib.sha256('votre-mot-de-passe'.encode()).hexdigest())"
```

Variables d'environnement equivalentes:

```bash
export ADMIN_EMAIL="admin@example.com"
export ADMIN_PASSWORD_HASH="hash_sha256_du_mot_de_passe"
```

## Firebase

En local, placez le fichier de service Firebase dans `firebase_credentials.json`.
En deploiement Streamlit, configurez la section `[firebase]` dans les secrets.
Un exemple complet est disponible dans `.streamlit/secrets.example.toml`.

Ne commitez jamais:

- `firebase_credentials.json`
- `.streamlit/secrets.toml`
- `.env`
- `historique_kfc.csv`
