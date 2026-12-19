# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Vite, React, and TypeScript. The brief allowed that stack or vanilla and asked for a simple static deploy. Vite gives a static build, a service worker, and Vitest.

## Users

Dmitriy, training alone in the gym on his iPhone. He follows a coach program and logs the session between sets.

## Product Purpose

A personal workout diary for one rotating four-workout block. Success is logging a full session offline, seeing the next weight, and keeping a backup file.

## Positioning

The plan, the coach's tags, and the next weight live on the phone. There is no account and no server.

## Operating Context

Used one-handed between sets. Four workouts rotate 1→2→3→4, not by weekday. Rest is timed. Left and right are logged separately on one-arm and one-leg work.

## Capabilities and Constraints

Client-only. IndexedDB, with localStorage if IndexedDB fails. Installable PWA. JSON export and import. Russian UI. Seeded with the current coach program. Technique text and the muscle map ship in the app. Video links are the user's own URLs. No accounts, no backend.

Inferred from the brief because this session did not pause for a naming interview: the product name in the interface is «Дневник».

## Brand Commitments

Graphite background, soft turquoise accent, numbered superset marks 1a/1b with a connecting line, and the coach's three tags: «Увеличиваем вес», «Оставляем вес», «Закрепляем вес». Turquoise updated to match the latest owner preference.

## Evidence on Hand

The coach program and trial list in the request. No separate photo library. The body map is drawn in the app.

## Product Principles

- The next set is reachable with a thumb.
- The phone keeps the data; a JSON file is the backup.
- Progression is explained in the coach's words and can be overridden.
- Left-side lag is visible, not averaged away.

## Accessibility & Inclusion

Large tap targets, Russian copy, visible text on the dark background, and inputs at 16px or larger so iOS does not zoom the page.
