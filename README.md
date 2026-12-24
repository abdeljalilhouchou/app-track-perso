# track.perso

**Application web personnelle pour suivre ses habitudes, son sport, son alimentation, son sommeil, son humeur et son budget, au même endroit.**

🔗 Démo : [app-track-perso.vercel.app](https://app-track-perso.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_%2B_Postgres-3ECF8E?logo=supabase&logoColor=white)
![Licence](https://img.shields.io/badge/licence-tous_droits_réservés-red)

> ⚠️ **Projet propriétaire.** Ce code est visible à titre de portfolio uniquement.
> Toute copie, réutilisation, modification ou redistribution est interdite sans
> l'autorisation écrite de l'auteur. Voir [LICENSE](LICENSE).

## Fonctionnalités

- **Habitudes** : habitudes quotidiennes et hebdomadaires, séries, badges, calendrier et carte de chaleur façon GitHub.
- **Sport** : musculation (programmes, progression), calisthenics, course à pied, bibliothèque d'exercices avec anatomie 3D, calendrier et statistiques.
- **Nutrition** : repas, calcul des apports, scan de code-barres et base d'aliments.
- **Humeur et sommeil** : suivi quotidien, tendances et analyses (par exemple l'humeur les jours de sport ou de repos).
- **Budget** : dépenses, plan, statistiques et export.
- **Journal, notes et bilan** : carnet, notes chiffrées côté serveur, bilan de la semaine et export PDF.
- **Application installable (PWA)** : mode hors ligne, notifications push et rappels par e-mail.
- **Sécurité** : authentification Supabase avec vérification en deux étapes, et Row Level Security pour que chaque utilisateur ne voie que ses propres données.

## Stack technique

| Couche | Technologies |
| --- | --- |
| Front-end | Next.js (App Router), React 19, TypeScript, Tailwind CSS 4, Framer Motion, Recharts, Three.js |
| Back-end | Server Actions et routes API Next.js, Supabase (Auth, PostgreSQL, RLS), migrations SQL versionnées |
| Services | Vercel (hébergement et tâches planifiées), Resend (e-mails), Web Push, PostHog (statistiques d'usage) |
| Qualité | ESLint, TypeScript strict, tests et vérifications dans `scripts/` |

## Structure

```
src/
  app/(app)/     # Pages protégées : dashboard, habits, sport, nutrition, humeur, sommeil, budget, journal, notes, bilan, profil
  app/api/       # Routes API (tâches planifiées, notifications)
  components/    # Composants d'interface
  lib/           # Logique métier, calculs et accès aux données
supabase/        # Schéma et migrations SQL
scripts/         # Tests et vérifications
docs/            # Notes de conception
```

## Crédits

Modèle anatomique 3D dérivé de [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) et BodyParts3D, sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Détails dans [public/models/anatomy](public/models/anatomy).

## Auteur

**Abdeljalil Houchou**, étudiant en MIAGE (développement informatique).
GitHub : [@abdeljalilhouchou](https://github.com/abdeljalilhouchou)

---

© 2026 Abdeljalil Houchou. Tous droits réservés.
