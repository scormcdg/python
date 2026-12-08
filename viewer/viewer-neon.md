# Résultats dans Neon : le guide complet

Comment les séries, les évaluations, le quiz de maths et le bac à sable envoient leurs résultats dans Neon, comment les lire avec le viewer de l'enseignant, comment les élèves voient les leurs avec « Mes résultats », et toutes les commandes SQL utiles.

> Les mots de passe, adresses et clés de ce document sont des exemples (`MOTDEPASSE_…`). Les vrais sont seulement dans les paquets SCORM, dans Moodle : jamais sur GitHub.

Toutes les commandes SQL se tapent dans l'**éditeur SQL de la console Neon**. Il vous connecte avec le propriétaire de la base (`neondb_owner`), sans mot de passe à taper.

---

## 1. Vue d'ensemble

```
 Séries (tortue, Robi)  ──┐  rôle serie_eleve : ajouter seulement
 Quiz de maths (oral)   ──┼──────────────────────────────►  resultats_series
 Bac à sable            ──┘                                  resultats_quizzmath
                                                             bac_sable
 Évaluation ─────────────── rôle eval_… (créé avant,  ─────►  resultats_exam
                            supprimé après)

 Viewer de l'enseignant ─── rôle prof_lecture : lire tout, déchiffrer les noms (clé privée)
                            + remplir acces_eleves (boutons « Ouvrir / Fermer aux élèves »)

 Viewer « Mes résultats » ─ rôle eleve_lecture : appeler mes_envois(empreinte) seulement
 (élèves)                   → uniquement ses propres envois, ceux que l'enseignant a ouverts
```

| Rôle Neon | Utilisé par | Droits |
|---|---|---|
| `serie_eleve` | `serie.js` des séries, `reglages.js` du quiz de maths et du bac à sable | INSERT sur `resultats_series`, `resultats_quizzmath`, `bac_sable` |
| `eval_…` (ex. `eval_ia`) | `serie.js` d'une évaluation | INSERT sur `resultats_exam`, le temps de l'évaluation |
| `prof_lecture` | `reglages.js` du viewer de l'enseignant | SELECT sur les 4 tables ; SELECT, INSERT, DELETE sur `acces_eleves` |
| `eleve_lecture` | `reglages.js` de « Mes résultats » | EXECUTE sur la fonction `mes_envois`, rien d'autre |

Chaque rôle a son mot de passe, donc sa propre adresse (le « code Neon ») :

```
postgresql://serie_eleve:MOTDEPASSE@ep-xxxx-pooler.c-3.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require
             └─ rôle ──┘ └─ mot ─┘ └─────────── serveur et base : toujours les mêmes ───────────┘
```

---

## 2. Ce qui est envoyé

Chaque envoi est **une ligne** : `id` (numéro), `data` (le JSON ci-dessous), `created_at` (heure du serveur, imposée par un trigger).

### Série

```json
{ "serie": "serie04", "titre": "Série 04 – Paramètres",
  "eleve_chiffre": "k3Vb9…Qw==", "date": "…", "python": "pyodide",
  "exercices": [ { "id": "ex1", "titre": "Exercice 1", "code": "…", "tests": [1, 1, 0, 1] } ] }
```

- `tests` : une valeur par vérification de l'exercice (1 réussie, 0 ratée). Robi : `[1]` ou `[0]` par niveau.
- `eleve_chiffre` : `{"login": login Moodle, "nom": "Nom, Prénom"}` chiffré avec la clé publique. Seul le viewer de l'enseignant le lit.
- `date` : heure de l'ordinateur de l'élève (falsifiable) ; l'heure qui compte est `created_at`.
- Bac à sable : même format, `tests: []` (pas de vérification).

### Quiz (quiz de maths, QCM d'une évaluation)

```json
{ "serie": "oral-m4-theorie", "titre": "…", "eleve_chiffre": "…", "quiz": true, "score": 14, "max": 20,
  "exercices": [ { "id": "q12", "titre": "Q12 – Limites", "categorie": "Limites",
                   "question": "lim[x→0] (sin x)/x vaut…",
                   "propositions": ["A. 0", "B. 1", "C. ∞", "D. n'existe pas"],
                   "reponse": "B. 1", "bonne_reponse": "B. 1", "juste": true, "tests": [1] } ] }
```

- `quiz: true` fait passer le viewer en mode quiz (une colonne par question).
- `id` fixe par question (`q1`, `q2`…) : c'est lui qui range les réponses dans les colonnes. Changer l'énoncé d'une question ne déplace pas sa colonne ; une question retirée se marque `etat: "exclue"` dans `questions.js` au lieu d'être effacée.
- Les propositions sont dans l'ordre vu par l'élève, avec la lettre qu'il avait à l'écran.

### Évaluation mixte (Robi + QCM)

Même format que le quiz, avec en plus `partie` dans chaque élément (`"Robi"` ou `"QCM"`) et des scores par partie :

```json
"scores": { "Robi": { "justes": 3, "total": 6 }, "QCM": { "justes": 12, "total": 20, "repondues": 16 } }
```

Le viewer s'en sert pour grouper les colonnes (R1–R6 puis Q1–Q20) et afficher une réussite par partie.

---

## 3. Les réglages

| Fichier | Réglages |
|---|---|
| `serie.js` d'une série | `neon` (adresse `serie_eleve`, ou `null` : pas de bouton d'envoi), `table: "resultats_series"`, `cle` (clé publique) |
| `serie.js` d'une évaluation | `neon` (adresse du rôle `eval_…`), `table: "resultats_exam"`, `cle` |
| `reglages.js` du quiz de maths | `neon` (`serie_eleve`), `table: "resultats_quizzmath"`, `cle` |
| `serie.js` du bac à sable | `neon` (`serie_eleve`), `table: "bac_sable"`, `cle` |
| `reglages.js` du viewer de l'enseignant | `neon` (`prof_lecture`), `tables`, `classes`, `sel_eleves`, `cle_privee` |
| `reglages.js` de « Mes résultats » | `mode: "eleve"`, `neon` (`eleve_lecture`), `sel_eleves`, `bonnes_reponses`, `test_login` |

La clé publique `cle` est la même partout. La clé privée `cle_privee` n'est **que** dans le viewer de l'enseignant. Le sel `sel_eleves` est le même dans les deux viewers.

---

## 4. Le viewer de l'enseignant (« Résultats dans Neon »)

Paquet SCORM **caché aux élèves** : il contient la clé privée et l'adresse qui lit tout.

### Réglages (`reglages.js`)

```js
var RESULTATS_REGLAGES = {
  neon: "postgresql://prof_lecture:MOTDEPASSE@…",
  tables: ["resultats_series", "resultats_exam", "resultats_quizzmath", "bac_sable"],
  classes: ["classes.csv"],          // plusieurs fichiers : ["classes-m1.csv", "classes-c2.csv"]
  sel_eleves: "…",                   // le même que dans « Mes résultats »
  cle_privee: "…"
};
```

- **Classes** : exports « Participants » de Moodle (colonnes Prénom, Nom de famille, Adresse de courriel, Groupes), déposés dans le paquet. Un élève est relié à ses envois par son login (l'adresse de courriel ou son début), sinon par « Nom, Prénom ». Un fichier réenregistré par un tableur (lignes entières entre guillemets) est relu correctement.
- Une table absente ou illisible est ignorée (message en haut).

### Séries

- Une ligne par élève (son dernier envoi) ; case **« tous les envois »** pour l'historique.
- Une colonne par exercice : un carré par vérification (vert/rouge) et le score.
- Ligne **« Réussite par vérification »** : pourcentage d'élèves qui réussissent chaque vérification.
- Évaluation (`resultats_exam`) : colonne « Total · note », note = points / total × 5 + 1, arrondie au demi.
- Clic sur une case : le code de l'élève, les vérifications, et **« Tester ce code »** (bac à sable dans une fenêtre surgissante, à autoriser pour le site Moodle). Pour Robi : « Niveau réussi / pas réussi ».

### Quiz et évaluations mixtes

- Une ligne **par envoi** ; case **« seulement la dernière tentative de chaque élève »**.
- Colonnes : Élève, Classe, Envoyé le, **Réussite** de l'envoi, une réussite par partie (« Robi 3/6 », « QCM 12/20 »), puis une colonne par question (Q1, Q2… ou R1…) : carré vert juste, rouge faux, blanc pas répondu.
- Ligne du haut : **pourcentage de bonnes réponses** par question.
- Clic sur une case : la question, les 4 propositions, la réponse de l'élève et la bonne réponse.
- Formules : `(a)/(b)` fraction, `x^2` ou `x^(n+1)` exposant, `x_1` indice, `lim[x→a]` limite, `∫[a→b]` intégrale.

### Téléchargements

- **Télécharger en CSV** : séries : nom, login, classe, date, vecteur de vérifications et score par exercice, total, code. Quiz : 1/0/vide par question, justes, questions, pourcentage, justes et total par partie (sans les réponses choisies).
- **CSV détaillé** (quiz) : une ligne par réponse : question, propositions A–D, réponse, bonne réponse, juste, partie, code (Robi).

### Accès des élèves

Pour la série et la classe affichées (toutes les tentatives) :

- **Ouvrir aux élèves** : chaque élève de cette classe voit ses envois de cette série dans « Mes résultats ».
- **Fermer aux élèves** : ils ne la voient plus. Les résultats ne sont pas touchés.
- À côté : « visibles par les élèves : 12/20 envois ». Un envoi arrivé après l'ouverture n'est pas visible : le bouton devient **« Ouvrir les nouveaux envois »**.

Ce que font les boutons : le viewer déchiffre le login de chaque envoi, calcule son **empreinte** (SHA-256 de `sel_eleves` + login en minuscules) et range dans `acces_eleves` une ligne (table, numéro de l'envoi, empreinte). Ni nom ni login n'y sont écrits.

---

## 5. Le viewer des élèves (« Mes résultats »)

Le **même `index.html`** que le viewer de l'enseignant, avec un autre `reglages.js` :

```js
var RESULTATS_REGLAGES = {
  mode: "eleve",
  neon: "postgresql://eleve_lecture:MOTDEPASSE@…",
  sel_eleves: "…",             // le même que chez l'enseignant
  bonnes_reponses: true,       // false : juste/faux sans la bonne réponse
  test_login: ""               // pour un essai hors Moodle seulement ; vide en classe
};
```

- L'élève est reconnu par son **login Moodle** (SCORM). Hors Moodle : « Ouvrez cette page depuis Moodle ».
- La page calcule l'empreinte de son login et appelle `mes_envois(empreinte)` : Neon ne renvoie que ses envois ouverts.
- Même tableau, même détail (code, « Tester ce code », réponses avec « votre réponse » et la bonne réponse). Pas de classes, pas de CSV, pas de champ d'adresse.
- Le paquet ne contient **ni clé privée ni liste des classes**.

**Limites** : l'adresse `eleve_lecture` est lisible avec F12. Elle ne permet que d'appeler `mes_envois` : pour voir les envois d'un camarade, il faudrait connaître son login et recalculer l'empreinte à la main. Hors des cours, coupez le rôle (`NOLOGIN`, voir plus bas).

---

## 6. SQL : mise en place (une seule fois)

### Les tables

```sql
CREATE TABLE resultats_series (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- même chose pour resultats_exam, resultats_quizzmath et bac_sable
CREATE TABLE resultats_exam      (LIKE resultats_series INCLUDING ALL);
CREATE TABLE resultats_quizzmath (LIKE resultats_series INCLUDING ALL);
CREATE TABLE bac_sable           (LIKE resultats_series INCLUDING ALL);
```

### L'heure du serveur

```sql
CREATE OR REPLACE FUNCTION date_serveur() RETURNS trigger AS $$
BEGIN NEW.created_at := now(); RETURN NEW; END $$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER date_serveur BEFORE INSERT OR UPDATE ON resultats_series    FOR EACH ROW EXECUTE FUNCTION date_serveur();
CREATE OR REPLACE TRIGGER date_serveur BEFORE INSERT OR UPDATE ON resultats_exam      FOR EACH ROW EXECUTE FUNCTION date_serveur();
CREATE OR REPLACE TRIGGER date_serveur BEFORE INSERT OR UPDATE ON resultats_quizzmath FOR EACH ROW EXECUTE FUNCTION date_serveur();
CREATE OR REPLACE TRIGGER date_serveur BEFORE INSERT OR UPDATE ON bac_sable           FOR EACH ROW EXECUTE FUNCTION date_serveur();
```

### Les rôles des séries et du viewer

```sql
CREATE ROLE serie_eleve WITH LOGIN PASSWORD 'MOTDEPASSE_SERIES';
GRANT INSERT ON resultats_series, resultats_quizzmath, bac_sable TO serie_eleve;

CREATE ROLE prof_lecture WITH LOGIN PASSWORD 'MOTDEPASSE_PROF';
GRANT SELECT ON resultats_series, resultats_exam, resultats_quizzmath, bac_sable TO prof_lecture;
```

### Les limites

```sql
ALTER ROLE serie_eleve  SET statement_timeout = '2s';
ALTER ROLE prof_lecture SET statement_timeout = '10s';

ALTER TABLE resultats_series    ADD CONSTRAINT taille_max CHECK (octet_length(data::text) <= 100000);
ALTER TABLE resultats_exam      ADD CONSTRAINT taille_max CHECK (octet_length(data::text) <= 100000);
ALTER TABLE resultats_quizzmath ADD CONSTRAINT taille_max CHECK (octet_length(data::text) <= 100000);
ALTER TABLE bac_sable           ADD CONSTRAINT taille_max CHECK (octet_length(data::text) <= 100000);
```

### « Mes résultats » (accès des élèves)

```sql
-- relie chaque envoi ouvert à l'empreinte du login de son élève
CREATE TABLE acces_eleves (
  tbl   text   NOT NULL,
  ligne bigint NOT NULL,
  h     text   NOT NULL,
  PRIMARY KEY (tbl, ligne)
);
CREATE INDEX acces_eleves_h ON acces_eleves (h);
GRANT SELECT, INSERT, DELETE ON acces_eleves TO prof_lecture;

-- les envois d'un élève, et rien d'autre
CREATE OR REPLACE FUNCTION mes_envois(cle text)
RETURNS TABLE (tbl text, data jsonb, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t text;
BEGIN
  IF cle !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
  FOR t IN SELECT DISTINCT a.tbl FROM acces_eleves a WHERE a.h = cle LOOP
    IF to_regclass(t) IS NOT NULL THEN
      RETURN QUERY EXECUTE format(
        'SELECT %L::text, r.data::jsonb, r.created_at::timestamptz FROM %I r JOIN acces_eleves a ON a.tbl = %L AND a.ligne = r.id WHERE a.h = $1',
        t, t, t) USING cle;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION mes_envois(text) FROM PUBLIC;

CREATE ROLE eleve_lecture WITH LOGIN PASSWORD 'MOTDEPASSE_ELEVES';
GRANT EXECUTE ON FUNCTION mes_envois(text) TO eleve_lecture;
ALTER ROLE eleve_lecture SET statement_timeout = '5s';
```

### Bonnes pratiques

- Créez les rôles **en SQL**, pas avec le bouton « Roles » de la console Neon : ceux-là reçoivent beaucoup de droits.
- Les mots de passe : voir la partie 7.

---

## 7. Les mots de passe : les tirer, les mettre, les changer

> Les vrais mots de passe ne s'écrivent **jamais** dans ce document ni sur GitHub : seulement dans l'éditeur SQL de Neon et dans les paquets SCORM déposés dans Moodle.

### Tirer un mot de passe

Longueur 24 à 32, **lettres et chiffres seulement** : rien à encoder dans l'adresse. Dans n'importe quel navigateur, F12, onglet Console, collez :

```js
Array.from(crypto.getRandomValues(new Uint8Array(32)), b => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[b % 62]).join("")
```

Un mot de passe différent par rôle.

### Construire l'adresse (le « code Neon »)

```
postgresql://ROLE:MOTDEPASSE@HOTE/neondb?sslmode=require&channel_binding=require
```

`HOTE` (`ep-…-pooler.….neon.tech`) est le même pour tous les rôles : recopiez-le d'une adresse qui marche déjà, ou prenez-le dans la console Neon, bouton « Connect ».

### Où va chaque mot de passe

| Rôle | Dans le SQL | Dans les paquets (réglage `neon`) |
|---|---|---|
| `serie_eleve` | `CREATE ROLE serie_eleve … PASSWORD '…'` | `serie.js` de **chaque série** (tortue, Robi), `serie.js` du bac à sable, `reglages.js` du quiz de maths |
| `prof_lecture` | `CREATE ROLE prof_lecture …` | `reglages.js` du viewer de l'enseignant |
| `eleve_lecture` | `CREATE ROLE eleve_lecture …` | `reglages.js` de « Mes résultats » |
| `eval_…` (un par évaluation) | `CREATE ROLE eval_… …` juste avant l'évaluation | `serie.js` du paquet de cette évaluation |
| `neondb_owner` | — | nulle part : l'éditeur SQL de la console s'en charge |

Le mot de passe du `CREATE ROLE` et celui de l'adresse doivent être **identiques**, caractère pour caractère.

### Changer un mot de passe

À faire si une adresse a fuité (publiée par erreur, vue par un élève hors du cadre prévu), ou en début d'année.

1. Tirez un nouveau mot de passe.
2. Dans l'éditeur SQL de Neon :

   ```sql
   ALTER ROLE serie_eleve WITH PASSWORD 'NOUVEAUMOTDEPASSE';
   ```

   L'ancienne adresse cesse aussitôt de marcher.
3. Mettez la nouvelle adresse dans **tous** les fichiers de la colonne « Dans les paquets » de ce rôle.
4. Remplacez ces paquets dans Moodle (activité, Paramètres, Paquet). Les élèves gardent leur progression.
5. Testez : « Envoyer mes résultats » dans une série (`serie_eleve`), le viewer s'ouvre (`prof_lecture`), « Mes résultats » s'affiche (`eleve_lecture`).

Entre les étapes 2 et 4, les envois avec l'ancienne adresse échouent (« password authentication failed ») : changez `serie_eleve` quand aucune classe ne travaille.

Cas particuliers :

- **`eval_…`** : on ne le change pas, on le supprime après l'évaluation (`DROP OWNED BY`, `DROP ROLE`) et on en crée un nouveau, avec un nouveau mot de passe, pour la suivante.
- **`eleve_lecture`** : pour couper l'accès sans rien changer dans les paquets, `ALTER ROLE eleve_lecture NOLOGIN;` suffit.
- **`neondb_owner`** : console Neon, page de la branche, « Roles », « Reset password ». Aucun paquet ne l'utilise.

### Vérifier qu'un rôle existe et peut se connecter

```sql
SELECT rolname, rolcanlogin FROM pg_roles WHERE rolname IN ('serie_eleve', 'prof_lecture', 'eleve_lecture') OR rolname LIKE 'eval\_%';
```

On ne peut pas relire un mot de passe dans Neon : en cas de doute, changez-le (étapes ci-dessus).

---

## 8. SQL : pour une évaluation

### Avant (juste avant le début)

```sql
CREATE ROLE eval_ia WITH LOGIN PASSWORD 'MOTDEPASSE_DU_SERIE_JS';   -- celui du serie.js du paquet
GRANT INSERT ON resultats_exam TO eval_ia;
ALTER ROLE eval_ia SET statement_timeout = '2s';
```

### Après

```sql
DROP OWNED BY eval_ia;   -- retire ses droits (sinon DROP ROLE refuse)
DROP ROLE eval_ia;
```

Les résultats restent dans `resultats_exam`. Un élève qui enverrait après coup reçoit une erreur.

### Vider les envois de test avant l'évaluation

```sql
DELETE FROM resultats_exam WHERE data->>'serie' = 'eval-robi-ia';
```

Pensez aussi à supprimer vos tentatives de test dans Moodle (rapports de l'activité SCORM).

### Le jour de l'évaluation

- Surveillance : Veyon suffit à repérer les outils de développement (F12).
- Safe Exam Browser : sites à autoriser : Moodle, `scormcdg.github.io`, `cdn.jsdelivr.net`, `esm.sh`, `*.neon.tech`. Dans Moodle, l'obligation d'utiliser SEB n'existe que pour l'activité Test, pas pour un SCORM.

---

## 9. SQL : accès des élèves

```sql
-- hors des cours : couper « Mes résultats »
ALTER ROLE eleve_lecture NOLOGIN;
-- en cours : le rouvrir
ALTER ROLE eleve_lecture LOGIN;

-- tout refermer d'un coup (plus rien de visible jusqu'à la prochaine ouverture)
TRUNCATE acces_eleves;

-- ce qui est ouvert, par table
SELECT tbl, count(*) AS envois, count(DISTINCT h) AS eleves FROM acces_eleves GROUP BY tbl;

-- ce qui est ouvert, par série
SELECT a.tbl, r.data->>'serie' AS serie, count(*) AS envois
FROM acces_eleves a JOIN resultats_series r ON a.tbl = 'resultats_series' AND r.id = a.ligne
GROUP BY 1, 2 ORDER BY 2;
```

---

## 10. SQL : vérifier la configuration

```sql
-- triggers de l'heure : INSERT et UPDATE pour chaque table
SELECT event_object_table, event_manipulation FROM information_schema.triggers
WHERE trigger_name = 'date_serveur' ORDER BY 1, 2;

-- droits des rôles sur les tables
SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
WHERE table_name IN ('resultats_series', 'resultats_exam', 'resultats_quizzmath', 'bac_sable', 'acces_eleves')
  AND grantee <> current_user
ORDER BY grantee, table_name;

-- qui peut écrire dans resultats_exam (rôles d'évaluation encore présents ?)
SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'resultats_exam';

-- droit d'appeler mes_envois
SELECT grantee, privilege_type FROM information_schema.routine_privileges WHERE routine_name = 'mes_envois';

-- limites
SELECT rolname, rolconfig FROM pg_roles WHERE rolconfig IS NOT NULL;
SELECT conrelid::regclass AS table_, conname FROM pg_constraint WHERE conname = 'taille_max';

-- rôles qui peuvent se connecter
SELECT rolname FROM pg_roles WHERE rolcanlogin ORDER BY 1;
```

Droits attendus : `serie_eleve` INSERT sur les séries, le quiz de maths et le bac à sable ; `prof_lecture` SELECT sur les 4 tables et SELECT/INSERT/DELETE sur `acces_eleves` ; `eleve_lecture` seulement EXECUTE sur `mes_envois` ; pendant une évaluation, `eval_…` INSERT sur `resultats_exam`.

---

## 11. SQL : consulter et gérer les données

### Consulter (les noms restent chiffrés)

```sql
-- nombre d'envois par série
SELECT data->>'serie' AS serie, count(*) AS envois, max(created_at) AS dernier
FROM resultats_series GROUP BY 1 ORDER BY 1;

-- une ligne par envoi et par exercice
SELECT created_at, e->>'id' AS exo, e->>'tests' AS tests
FROM resultats_series, jsonb_array_elements(data->'exercices') AS e
WHERE data->>'serie' = 'serie05' ORDER BY created_at;

-- réussite d'une question de quiz
SELECT e->>'id' AS question, round(100.0 * avg((e->>'juste')::boolean::int)) AS pourcentage
FROM resultats_quizzmath, jsonb_array_elements(data->'exercices') AS e
GROUP BY 1 ORDER BY 1;
```

### Taille de la base

```sql
-- taille totale de la base
SELECT pg_size_pretty(pg_database_size(current_database()));

-- par table : total (avec index) et données seules
SELECT relname AS table_, pg_size_pretty(pg_total_relation_size(relid)) AS total,
       pg_size_pretty(pg_relation_size(relid)) AS donnees
FROM pg_statio_user_tables ORDER BY pg_total_relation_size(relid) DESC;

-- poids des JSON eux-mêmes
SELECT pg_size_pretty(sum(pg_column_size(data))) FROM resultats_series;
```

La taille affichée par Neon (quelques dizaines de Mo) inclut l'historique de la branche et les fichiers internes de Postgres : vos données n'en sont qu'une petite partie.

### Effacer

```sql
-- les envois d'une série de test
DELETE FROM resultats_series WHERE data->>'serie' = 'test';
-- une série avant une date
DELETE FROM resultats_series WHERE data->>'serie' = 'serie05' AND created_at < '2026-09-01';
-- tout le quiz de maths
TRUNCATE resultats_quizzmath;
-- tout (fin d'année), sans retour possible
TRUNCATE resultats_series, resultats_exam, resultats_quizzmath, bac_sable, acces_eleves;
```

Avant d'effacer, gardez une trace : « Télécharger en CSV » dans le viewer.

### Rôles

```sql
ALTER ROLE serie_eleve WITH PASSWORD 'NOUVEAUMOTDEPASSE';   -- puis les paquets : voir partie 7
REVOKE ALL ON resultats_series, resultats_exam FROM nom_du_role;
DROP OWNED BY nom_du_role;
DROP ROLE nom_du_role;
```

---

## 12. Les clés

- **Clé publique** (`cle`, dans chaque série) : chiffre seulement. RSA-OAEP 2048 bits, SHA-256 ; le même élève donne un texte différent à chaque envoi.
- **Clé privée** (`cle_privee`, viewer de l'enseignant seulement) : déchiffre. Gardez-en une copie hors de Moodle et de GitHub : sans elle, les noms ne sont plus lisibles. Ne la mettez **jamais** dans « Mes résultats » : n'importe quel élève pourrait alors lire tous les noms.
- **Sel** (`sel_eleves`, dans les deux viewers) : sert à calculer les empreintes des logins. Le changer rend invisibles les envois déjà ouverts : refaites alors `TRUNCATE acces_eleves;` puis rouvrez.

Nouvelle paire de clés (seulement si la clé privée a fuité ou est perdue), dans la console du navigateur :

```js
(async () => {
  const k = await crypto.subtle.generateKey({ name: "RSA-OAEP", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["encrypt", "decrypt"]);
  const b64 = async (f, c) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey(f, c))));
  console.log("cle (serie.js) :\n" + await b64("spki", k.publicKey));
  console.log("cle_privee (reglages.js) :\n" + await b64("pkcs8", k.privateKey));
})();
```

---

## 13. Ce qui est protégé, ce qui ne l'est pas

| Risque | Protection |
|---|---|
| Lire les noms dans la base | chiffrés ; seule la clé privée (viewer de l'enseignant) les lit |
| Lire ou modifier les envois avec l'adresse d'une série | impossible : `serie_eleve` peut seulement ajouter |
| Lire toute la base avec l'adresse de « Mes résultats » | impossible : `eleve_lecture` ne peut qu'appeler `mes_envois` |
| Voir les envois d'un camarade dans « Mes résultats » | il faut son login et recalculer l'empreinte à la main ; accès coupé hors des cours (`NOLOGIN`) |
| Faux résultats d'évaluation | table à part, rôle créé juste avant et supprimé juste après |
| Lire les bonnes réponses d'un QCM pendant l'évaluation | possible avec F12 (elles sont dans le paquet) ; surveillance Veyon ou Safe Exam Browser |
| Antidater un envoi | `created_at` imposé par le serveur |
| Envoi énorme, requête qui tourne | `taille_max` (100 Ko) et `statement_timeout` |
| Faux résultats de série au nom d'un autre | pas protégé : les séries servent au suivi, pas à une note |

---

## 14. Pièges fréquents

| Symptôme | Cause probable |
|---|---|
| « permission denied for table … » à l'envoi | GRANT INSERT oublié, ou `table` de `serie.js` différente |
| « password authentication failed » | mot de passe de l'adresse différent du CREATE ROLE ou de l'ALTER ROLE, ou rôle supprimé (partie 7) |
| Viewer : « Table illisible : … » | GRANT SELECT oublié pour `prof_lecture`, ou table pas créée |
| Viewer : élève « illisible (autre clé) » | la série a une autre clé publique |
| Viewer : la classe ne s'affiche pas | `classes.csv` absent du paquet, sans colonne « Groupes », ou login différent de l'adresse de courriel |
| Viewer : « accès des élèves pas installé » | SQL de la partie 6 « Mes résultats » pas exécuté |
| « Mes résultats » : « pas consultables pour le moment » | rôle `eleve_lecture` en `NOLOGIN`, ou mauvais mot de passe |
| « Mes résultats » : « Aucun envoi à afficher » | rien d'ouvert pour cet élève : « Ouvrir aux élèves » dans le viewer |
| « Mes résultats » : un envoi récent manque | arrivé après l'ouverture : « Ouvrir les nouveaux envois » |
| « Mes résultats » : « Ouvrez cette page depuis Moodle » | page ouverte hors de Moodle |
| DROP ROLE refuse | faire d'abord `DROP OWNED BY nom_du_role;` |
| « violates check constraint taille_max » | envoi de plus de 100 Ko |
| « Tester ce code » ne fait rien | fenêtres surgissantes bloquées pour le site Moodle |
