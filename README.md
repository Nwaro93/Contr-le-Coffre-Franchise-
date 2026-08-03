# Controle Coffre Franchise

Application Streamlit pour le controle et l'audit du coffre: saisie des billets,
pieces, rouleaux, petite caisse, caissons, calcul de l'ecart et generation PDF.

## Migration Cloudflare Workers

Une nouvelle version React + Cloudflare Workers est en cours de migration dans
ce depot. L'application Streamlit reste disponible pendant la transition.

La version Workers ajoute:

- une interface React/Vite pour l'audit coffre;
- une API Worker pour la session admin et l'historique;
- une base Cloudflare D1 pour les audits;
- des tests TypeScript pour les calculs de caisse;
- une configuration Wrangler prete a raccorder a un vrai `database_id`.

Commandes principales:

```bash
npm install
npm test
HOME=/private/tmp npm run build
```

Le build supprime automatiquement les fichiers `.dev.vars` qui pourraient etre
copies dans `dist/` par l'outillage local Cloudflare.

Pour le developpement local Workers:

```bash
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply controle-coffre --local
npm run dev
```

Avant de deployer sur Cloudflare, creer une base D1 et remplacer le
`database_id` de `wrangler.jsonc`.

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
