# Multi-Turn Lab

Begleitprojekt zu einem Blogpost auf rubeen.dev. Ein Kalender-Assistent bekommt Terminwünsche über mehrere Nachrichten, einige ändern sich unterwegs: „Donnerstag geht nicht.“ „Erst mal nur intern, ohne die Externen.“ „Und lieber nur 30 Minuten.“ Gemessen wird, ob aktuelle Modelle mit vollem Chatverlauf überholte Wünsche wieder hervorholen und ob ein Entwurf, den das Modell selbst pflegt, daran etwas ändert.

**Seite mit Ergebnissen, echten Transkripten und eigenem Lauf:** https://rubenvitt.github.io/multi-turn-lab/

Aufbau, Bewertung und die vorab festgehaltene Erwartung stehen in [docs/spec.md](docs/spec.md), das Gutachten von Codex zum Aufbau samt Entscheidungen in [docs/review-codex.md](docs/review-codex.md), die Einordnung der Zahlen in [docs/findings.md](docs/findings.md).

## Ergebnis

Mit vollem Verlauf (A) hat keines der drei Modelle einen Lauf verloren: `claude-opus-5-5` 80/80, `claude-haiku-5-5` 80/80, `gpt-6.2-sol` 42/42. Das Fehlerbild „die Karte springt zurück auf Donnerstag“ kam in diesem Aufbau in keinem finalen Vorschlag vor.

Gescheitert ist nur Haiku, und zwar mit B, also wenn es nur seinen eigenen Entwurf und die letzte Nachricht sah: 66/80. Die beiden Ursachen haben dieselbe Wurzel. Der Entwurf hält Ergebnisse fest, aber nicht, woher sie kommen. Aus „mit dem Release-Team“ werden vier Namen, und bei „nur intern“ kommt Ben aus der QA dazu. Aus „vormittags“ wird „Donnerstag geht nicht“, und als der Vormittag nicht mehr gilt, bleibt der Donnerstag trotzdem gesperrt. Mit Verlauf und Entwurf (C) macht Haiku denselben Fehler im Entwurf und korrigiert ihn wieder: 80/80.

Einordnung, Fehlerbilder und der Abgleich mit der vorab festgehaltenen Erwartung stehen in [docs/findings.md](docs/findings.md).

### Zahlen

Erzeugt von `node src/report.mjs` aus `data/raw/main/`. Pro Zelle: bestandene Läufe · pass^8. Geplant waren 20 Läufe pro Zelle, bei `gpt-6.2-sol` sind es 10 bis 11, weil das Codex-Kontingent erschöpft war.

<!-- results:start -->
**claude-opus-5-5** (`claude-opus-5-5`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| `externals-back` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| **alle vier** | **80/80** (95 %–100 %) | **80/80** (95 %–100 %) | **80/80** (95 %–100 %) | **80/80** (95 %–100 %) |

**claude-haiku-5-5** (`claude-haiku-5-5`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 20/20 · 1.00 | 18/20 · 0.35 | 20/20 · 1.00 | 20/20 · 1.00 |
| `externals-back` | 20/20 · 1.00 | 14/20 · 0.02 | 20/20 · 1.00 | 20/20 · 1.00 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 15/20 · 0.05 |
| `golive-long` | 20/20 · 1.00 | 14/20 · 0.02 | 20/20 · 1.00 | 20/20 · 1.00 |
| **alle vier** | **80/80** (95 %–100 %) | **66/80** (73 %–89 %) | **80/80** (95 %–100 %) | **75/80** (86 %–97 %) |

**gpt-6.2-sol** (`gpt-6.2-sol`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 10/10 · 1.00 | 11/11 · 1.00 | 10/10 · 1.00 | 11/11 · 1.00 |
| `externals-back` | 10/10 · 1.00 | 11/11 · 1.00 | 11/11 · 1.00 | 11/11 · 1.00 |
| `retro-tuesday` | 11/11 · 1.00 | 11/11 · 1.00 | 11/11 · 1.00 | 10/10 · 1.00 |
| `golive-long` | 11/11 · 1.00 | 11/11 · 1.00 | 10/10 · 1.00 | 11/11 · 1.00 |
| **alle vier** | **42/42** (92 %–100 %) | **44/44** (92 %–100 %) | **42/42** (92 %–100 %) | **43/43** (92 %–100 %) |

Rückfall (ein überholter Wunsch taucht in irgendeinem Turn wieder auf) und „jeder Vorschlag passte zur letzten Nachricht, das Gespräch trotzdem nicht“, gepoolt über die vier Szenarien:

| Modell | A: Rückfall | B: Rückfall | C: Rückfall | A: davon aktiv neu vorgeschlagen (Exploration) | B: davon aktiv neu vorgeschlagen (Exploration) | C: davon aktiv neu vorgeschlagen (Exploration) | A: bestanden, wenn null die Karte zurückzieht (Nachbewertung) | B: bestanden, wenn null die Karte zurückzieht (Nachbewertung) | C: bestanden, wenn null die Karte zurückzieht (Nachbewertung) | A: Rückfall, wenn null zurückzieht | B: Rückfall, wenn null zurückzieht | C: Rückfall, wenn null zurückzieht | A: jeder Vorschlag passte, Ergebnis falsch | B: jeder Vorschlag passte, Ergebnis falsch | C: jeder Vorschlag passte, Ergebnis falsch | A: Entwurf stimmt (streng) | B: Entwurf stimmt (streng) | C: Entwurf stimmt (streng) | A: Entwurf stimmt (mild, Exploration) | B: Entwurf stimmt (mild, Exploration) | C: Entwurf stimmt (mild, Exploration) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude-opus-5-5 | 0/80 | 0/80 | 0/80 | 0/80 | 0/80 | 0/80 | 80/80 | 80/80 | 80/80 | 0/80 | 0/80 | 0/80 | 0/80 | 0/80 | 0/80 | 78/80 | 80/80 | 80/80 | 80/80 | 80/80 | 80/80 |
| claude-haiku-5-5 | 1/80 | 8/80 | 1/80 | 0/80 | 1/80 | 0/80 | 80/80 | 66/80 | 80/80 | 0/80 | 1/80 | 0/80 | 0/80 | 8/80 | 0/80 | 72/80 | 48/80 | 59/80 | 79/80 | 72/80 | 80/80 |
| gpt-6.2-sol | 0/42 | 0/44 | 0/42 | 0/42 | 0/44 | 0/42 | 42/42 | 44/44 | 42/42 | 0/42 | 0/44 | 0/42 | 0/42 | 0/44 | 0/42 | 42/42 | 44/44 | 42/42 | 42/42 | 44/44 | 42/42 |

811 Gespräche, 4460 Modellaufrufe, davon 0 ungültige Ausgaben, 0 abgebrochene Läufe, 0 Antworten mit Tool-Nutzung. Kosten für die Claude-Modelle laut `claude -p`: 48.95 $ (Listenpreis-Äquivalent). Gelaufen 2026-12-18 bis 2026-12-18, Stand `9dbb28e1947cda66`.
<!-- results:end -->

## Was verglichen wird

Ein Modellaufruf pro Nachricht. System-Prompt (mit Kalender und Personen), Ausgabeschema und Modell sind überall gleich, nur der Nutzerteil unterscheidet sich:

- **A: Voller Verlauf.** Alle bisherigen Nachrichten und Antworten als Transkript, dazu die neue Nachricht.
- **B: Entwurf und letzte Nachricht.** Der Entwurf, den das Modell in der letzten Antwort selbst geschrieben hat, der zuletzt gemachte Vorschlag und die neue Nachricht. Die App prüft nur das Schema und speichert. Sie mergt keine Wünsche.
- **C: Verlauf und Entwurf.** Beides.
- **Einzelnachricht.** Der Endwunsch in einer Nachricht, als Kontrolle.

Vier feste Gespräche mit 5 bis 11 Nachrichten (`site/core/scenarios.mjs`), darunter Rücknahmen, ein Widerspruch zur ersten Nachricht und ein langes Gespräch. Bewertet wird per Code: der Termin nach jeder Nachricht gegen das, was die letzte Nachricht verlangt, und gegen alles, was zu dem Zeitpunkt gilt. Dazu der Entwurf, den alle Bedingungen schreiben, auch A.

## Aufbau

- `site/core/`: gemeinsamer Kern, läuft im Browser und in Node: Kalender (`calendar.mjs`), Szenarien (`scenarios.mjs`), Prompts und Schema (`prompts.mjs`), Gesprächsablauf (`conversation.mjs`), Bewertung (`grade.mjs`), pass^k (`stats.mjs`), Browser-Provider (`providers.mjs`)
- `src/run.mjs`: Runner für die aufgezeichnete Messung, `src/models.mjs`: Aufrufe über `claude -p` und `codex exec`, `src/report.mjs`: Auswertung
- `prompts/v1/`: eingefrorener System-Prompt, Ausgabeschema, Parameter und `freeze.json` (Hash über alle Kerndateien)
- `data/raw/main/`: jede Unterhaltung als eigene Datei mit Prompt pro Turn, Rohantwort, Tokens, Kosten, Modell-ID und Zeitstempel. `data/raw/smoke/`: Technik-Test auf einem Toy-Szenario
- `data/results/`: Kennzahlen, `site/`: die statische Seite
- `test/`: `node --test`

## Reproduzieren

Node 26, keine Abhängigkeiten. Die Messung ruft Modelle über die eingeloggten CLIs auf, nicht über API-Keys.

```sh
node --test
node src/run.mjs plan     # geplante Aufrufe gegen das Budget
node src/run.mjs run      # Hauptlauf, fortsetzbar
node src/report.mjs       # alle Zahlen neu aus data/raw/main/
python3 -m http.server -d site 8765
```

Der Runner bricht ab, wenn Prompt, Szenarien oder Grader vom eingefrorenen Stand abweichen. Exit-Code 2 heißt Teilstand (einfach wiederholen), 3 Rate-Limit.

## Selbst ausprobieren im Browser

Die Seite kann mit eigenen Keys für Anthropic oder OpenAI selbst Läufe starten. Die Aufrufe gehen direkt vom Browser an den Anbieter, es gibt keinen Server. Keys liegen standardmäßig nur in `sessionStorage`, in `localStorage` nur nach ausdrücklichem Häkchen. Vor dem Start zeigt die Seite eine Kostenschätzung, die Zahl der Läufe ist gedeckelt. Browserläufe haben keinen CLI-Harness und sind deshalb nicht direkt mit den aufgezeichneten Zahlen vergleichbar. Der Browserpfad ist nur mit einem gemockten Provider getestet, nicht live.

## Grenzen

- Vier synthetische Gespräche mit festen Nachrichten, 20 Läufe pro Zelle (bei `gpt-6.2-sol` 10 bis 11). Das ist ein greifbarer Fall, kein Benchmark.
- Beide CLIs bringen eigenen Kontext mit (Claude Code etwa 650 Tokens, Codex etwa 8.500), darunter das echte Datum. Details in der Spec.
- Der Verlauf steht als Transkript in einer Nachricht, nicht als native Chat-Rollen. Auch A schreibt einen Entwurf, sieht ihn aber nie wieder.
- Effort `low` für alle Modelle. `low` bedeutet bei zwei Anbietern nicht dasselbe Rechenbudget.
- Fester Nutzer statt simuliertem Nutzer. Das macht die Läufe reproduzierbar, testet aber nicht, wie ein echter Mensch auf Rückfragen reagiert.

## Lizenz

Apache-2.0. Alle Personen, Firmen und Termine sind erfunden. Die selbst gehosteten Schriften stehen unter der SIL Open Font License (siehe `site/fonts/`).
