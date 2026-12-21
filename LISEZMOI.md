# Vocabulaire v2.8 : application Android (PWA)

Nouvelle version de l'application WinDev « Vocab ». Elle reprend le même principe et les mêmes données.
C'est une **application web installable (PWA)** : une fois installée sur Android, elle a son icône,
s'ouvre en plein écran et **fonctionne sans connexion Internet**.

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | Toute l'application (écrans, logique, styles) |
| `manifest.webmanifest` | Nom, icône et couleurs de l'appli installée |
| `verifier.js`, `exemples.js` | Vérification en ligne et phrases d'exemple |
| `grammaire.js`, `grammaire-app.js` | Leçons, phrases et écran Grammaire |
| `quarantaine.js` | Écran des mots en quarantaine |
| `sauvegarde.js` | Sauvegarde complète et restauration |
| `sw.js` | Fonctionnement hors connexion |
| `icon-192.png`, `icon-512.png` | Icônes |

## Installer sur le téléphone

Une PWA doit être servie en **https** une première fois. La solution la plus simple et gratuite est GitHub Pages :

1. Crée un dépôt GitHub (par ex. `vocab`) et envoie-y le contenu de ce dossier `VocabApp`
   (avec GitHub Desktop : *File → Add local repository*, puis *Publish repository*).
2. Sur github.com : *Settings → Pages → Branch : main / (root) → Save*.
   Au bout d'une minute, l'appli est en ligne à `https://<ton-compte>.github.io/vocab/`.
3. Sur le téléphone Android, ouvre cette adresse dans **Chrome**, puis menu ⋮ → **Installer l'application**
   (ou « Ajouter à l'écran d'accueil »).
4. Dans l'appli : onglet **Base** → **Importer un fichier** → choisis ton `global.txt`
   (copie-le d'abord sur le téléphone, par exemple dans *Téléchargements*).

Tes mots restent **uniquement sur le téléphone**. Le site ne contient que le programme, jamais tes données.

> Pour avoir un vrai fichier `.apk`, entre l'adresse GitHub Pages sur https://www.pwabuilder.com :
> il génère un paquet Android à partir de la PWA.

## Fonctions reprises de l'ancienne application

- **Test** : sens Français → Anglais, Anglais → Français ou **aléatoire**. Le bouton **?** affiche la réponse, puis tu réponds **OK** ou **KO**.
  - Chaque réponse met à jour : nombre de présentations, réponses justes, réponses justes d'affilée, date et indicateur « déjà posé ».
  - Après **3 bonnes réponses d'affilée sur 3 jours différents**, le mot devient **connu** et n'est plus posé (v2.3).
    Plusieurs OK le même jour ne comptent qu'une fois : la mémoire immédiate ne suffit pas. Un mot réussi n'est plus montré ce jour-là. Un KO remet le compteur à 0.
  - Seuls les mots ni connus ni déjà posés sont tirés. Quand il n'en reste plus, l'appli propose la **RAZ**, qui remet les mots déjà posés en jeu.
  - Statistiques du mot : n°, présentations, justes, d'affilée, dernière présentation, date de saisie.
  - Répartition {0} {1} {2} / connus, comme dans la version Kivy.
- **Saisie** : ajout de mots en continu, avec n° et date de saisie automatiques et le message « Enregistrement effectué ».
- **Liste** : vue Français ou Anglais, avec filtres *À poser / Déjà posés / Connus* (cumulables).
  Les mots déjà posés sont en italique souligné, les mots connus en gris. Touche un mot pour ouvrir sa fiche et le modifier.
- **Base** : statistiques générales (ancien bouton « Info base »).

## Améliorations

- **Pendant le test** (v2.8) :
  - 🗑 **supprimer** le mot affiché ;
  - mention **🌐 Vérifiée le…** (avec le résultat) sur la carte d'un mot déjà vérifié en ligne ; elle disparaît si le mot est modifié ensuite ;
  - après une vérification : **⚠ Marquer « douteuse »** (mention affichée sur la carte) ou **🚧 Mettre en quarantaine** ;
  - **💬 phrase d'aide** : quand un mot anglais a une phrase d'exemple, on peut la voir avant de répondre ; le mot compte alors comme non su.
- **🚧 Quarantaine** (v2.8) : les mots mis de côté ne sont plus posés. L'écran Quarantaine (bouton sur Test et Liste, ligne dans Base)
  permet de les corriger (avec la vérification en ligne), de les réintégrer ou de les supprimer. Ils gardent leurs statistiques.
- **💾 Sauvegarde complète** (v2.7) : **Base → Sauvegarder tout** crée un seul fichier `vocab_sauvegarde_AAAAMMJJ.txt` avec les mots, la progression,
  les phrases d'exemple, le rythme des mots, la grammaire, l'historique et les réglages. **Restaurer** le relit, par exemple sur un nouveau téléphone
  (il remplace alors tout ce qui est sur l'appareil). L'export `global.txt` reste disponible, avec les mots et leurs statistiques seulement.
- **💬 Phrase d'exemple** (v2.6) : une fois la réponse affichée, l'appli cherche des phrases traduites sur Tatoeba.org
  (celles qui contiennent ton mot **et** sa traduction d'abord). Garde celle qui te plaît ou écris la tienne : elle s'affiche ensuite
  **hors connexion**. Disponible aussi sur la fiche du mot. Les phrases restent sur le téléphone (elles ne sont pas dans `global.txt`).
- **Bouton « Difficile »** (v2.6) : le mot revient le lendemain, sans compter d'erreur ni de jour réussi (flèche ↑ au clavier).
- **Rythme propre à chaque mot** (v2.6) : les délais sont multipliés par un facteur de 0,5 à 2 (+0,1 par jour réussi, −0,15 pour « Difficile », −0,2 pour un KO).
  Un mot **connu** puis oublié n'a plus que 2 jours à réussir (au lieu de 3) pour le redevenir. Ces règles valent aussi pour la grammaire.
- **🌐 Vérifier une traduction en ligne** (v2.5) : après avoir révélé la réponse, « Un doute ? Vérifier la traduction » interroge
  deux services gratuits (Wiktionary et MyMemory). L'appli indique si la traduction est confirmée, mal orthographiée ou non confirmée,
  et propose des corrections à appliquer d'un appui (**Corriger**, **Remplacer**, **+ Ajouter**, puis **Rétablir** si besoin).
  Liens directs vers WordReference, Linguee et Google Traduction. Aussi disponible dans **Saisie**, où le bouton sert de traducteur.
  Nécessite internet ; seul le mot vérifié est envoyé à ces services.
- **📖 Grammaire** (v2.5) : 18 thèmes (présent, passé, futur, conditionnel, if, modaux, passif, discours indirect…), 216 phrases à traduire.
  - **Leçon** pour chaque thème : emploi, formation, mots indices, pièges pour les francophones, exemples. Guide « Quel temps choisir ? ».
  - On peut écrire sa traduction : l'appli montre les différences avec la bonne réponse, et une explication accompagne chaque phrase.
  - Même répétition espacée que les mots ; **Séance mélangée** pour s'entraîner à choisir le bon temps.
  - La progression de grammaire reste sur le téléphone (elle n'est pas dans `global.txt`).
  - Contenu modifiable dans `grammaire.js` : ajouter les nouvelles phrases **à la fin** d'un thème.
- **🧠 Apprentissage par répétition espacée** (mode par défaut, v2.1) :
  - un mot raté revient **3 mots plus tard**, et ainsi de suite jusqu'à ce que tu le saches ;
  - un mot su revient ensuite **le lendemain**, puis **3 jours** après, puis **7 jours**… (selon les réponses justes d'affilée), jusqu'à être « connu » ;
  - ordre de priorité : mots ratés → révisions du jour → nouveaux mots (**20 par jour** par défaut, réglable ; bouton « +10 nouveaux mots ») ;
  - un badge sur la carte indique pourquoi le mot est posé (Raté / Révision / Nouveau).
  L'ancienne méthode (au hasard parmi les mots non posés, avec RAZ) reste disponible dans **Base → Réglages**.
- **🔄 Vérification des mots connus** (v2.4) : un mot connu revient après **120 jours**, puis 240, 480… s'il est encore su
  (10 vérifications par jour au maximum, réglable). Raté, il **repart en apprentissage**.
- **🐢 Mots tenaces** : un mot raté 5 fois (réglable) est signalé sur la carte, avec un message t'invitant à ajouter un indice
  entre parenthèses dans sa fiche. Filtre « Tenaces » dans la liste.
- **Motivation** : série de jours d'exercice (🔥), objectif de réponses par jour (30 par défaut) avec barre de progression,
  et dans **Base → Progression** la courbe des mots connus jour après jour (touche la courbe pour voir les valeurs) et le tableau des séances.
  Cet historique reste sur le téléphone (il n'est pas dans `global.txt`).
- **📅 Révision du jour** : repasse tous les mots vus aujourd'hui, jusqu'à ce qu'ils soient tous réussis
  (un mot raté revient quelques mots plus tard). Ce mode d'entraînement **ne modifie pas les statistiques**.
- **Erreurs** : mode qui ne pose que les mots ratés (colonne `J`). Un OK retire le mot de la liste.
- **Annuler** la dernière réponse (en cas d'erreur de doigt), **Passer** un mot, **Modifier** le mot en cours.
- **Prononciation** (🔊) par la synthèse vocale du téléphone, avec une option de lecture automatique de la réponse.
- **Recherche** dans la liste (sans tenir compte des accents) et **tris** : n°, alphabétique, date, plus difficiles.
- **Détection des doublons et des mots proches** à la saisie (v2.2) : mots identiques, fautes d'orthographe proches (« Robinnet » → Robinet), mots contenus dans un autre ; sans tenir compte des accents, majuscules et articles (le, la, to, the…). Touche une suggestion pour ouvrir sa fiche.
- Sur la fiche d'un mot : **Supprimer**, **Remettre à apprendre**, **Interroger ce mot**.
- Liste : filtres supplémentaires **À réviser** et **Vus aujourd'hui** ; la fiche du test affiche la **date de prochaine révision**.
- **Seuil « connu »** réglable (3 par défaut) et **noms des langues** modifiables (pour réviser une autre langue).
- **Export / sauvegarde** au format d'origine, **identique octet par octet** au `global.txt` (encodage Windows-1252),
  donc relisible par tes anciens outils. Sur Android, l'export ouvre le menu de partage (Drive, mail…).
- Thème sombre automatique. Raccourcis clavier sur PC : Espace = ?, → = OK, ← = KO, Retour arrière = annuler.

## Format du fichier (inchangé)

Texte séparé par tabulations, première ligne d'en-tête :

```
Num  Mot1  Total1  Rép_OK1  Suite1  Date1  Flag1  Obs1  Mot2  Total2  Rép_OK2  Suite2  Date2  Flag2  Obs2  J  date_J  date_saisie
```

- `Flag` = déjà posé, `Obs` = connu, `Suite` = réponses justes d'affilée.
- `J` = 1 si le mot est dans les erreurs à revoir, `date_J` = date de dernière révision.
- L'import accepte l'UTF-8 comme le Windows-1252.

## Tester sur le PC

```
python -m http.server 8765 --directory VocabApp
```
puis ouvrir http://localhost:8765.
