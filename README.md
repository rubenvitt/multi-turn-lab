# Multi-Turn Lab

Begleitprojekt zu einem Blogpost auf rubeen.dev. Ein Kalender-Assistent bekommt Terminwünsche über mehrere Nachrichten, einige ändern sich unterwegs: „Donnerstag geht nicht.“ „Erst mal nur intern, ohne die Externen.“ „Und lieber nur 30 Minuten.“ Gemessen wird, ob aktuelle Modelle mit vollem Chatverlauf überholte Wünsche wieder hervorholen und ob ein Entwurf, den das Modell selbst pflegt, daran etwas ändert.

**Seite mit Ergebnissen, echten Transkripten und eigenem Lauf:** https://rubenvitt.github.io/multi-turn-lab/

Aufbau, Bewertung und die vorab festgehaltene Erwartung stehen in [docs/spec.md](docs/spec.md), das Gutachten von Codex zum Aufbau samt Entscheidungen in [docs/review-codex.md](docs/review-codex.md), die Einordnung der Zahlen in [docs/findings.md](docs/findings.md).

## Ergebnis

Mit vollem Verlauf (A) hat keines der drei Modelle einen Lauf verloren: `claude-opus-5-5` 80/80, `claude-haiku-5-5` 80/80, `gpt-6.2-sol` 42/42. Das Fehlerbild „die Karte springt zurück auf Donnerstag“ kam im Hauptlauf mit diesen drei Modellen in keinem finalen Vorschlag vor. Im nachträglichen [Zusatzlauf mit kleineren Modellen](#zusatzlauf-kleinere-modelle) kommt es vor, bei Mistral Large 4.

Gescheitert ist nur Haiku, und zwar mit B, also wenn es nur seinen eigenen Entwurf und die letzte Nachricht sah: 66/80. Die beiden Ursachen haben dieselbe Wurzel. Der Entwurf hält Ergebnisse fest, aber nicht, woher sie kommen. Aus „mit dem Release-Team“ werden vier Namen, und bei „nur intern“ kommt Ben aus der QA dazu. Aus „vormittags“ wird „Donnerstag geht nicht“, und als der Vormittag nicht mehr gilt, bleibt der Donnerstag trotzdem gesperrt. Mit Verlauf und Entwurf (C) macht Haiku denselben Fehler im Entwurf und korrigiert ihn wieder: 80/80.

Ein dritter, ebenfalls nachträglicher Lauf testet das Gegenmuster: [Stand in der Anwendung (D/E)](#zusatzlauf-stand-in-der-anwendung-de). Die App führt den Stand, das Modell schlägt nur Änderungen mit Herkunft vor. Damit bestehen Mistral 79/80 und GLM 80/80, und kein finaler Vorschlag springt mehr auf den ausgeschlossenen Donnerstag zurück.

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

## Zusatzlauf: kleinere Modelle

Nachträglich, nach Sicht der Ergebnisse oben (18.12.2026), mit unveränderten Szenarien, Prompts und Gradern. Frage: Scheitern kleinere, günstigere Modelle auch mit vollem Verlauf? Die Modelle liefen über ein EU-Gateway mit Anthropic-kompatibler API, ebenfalls über `claude -p` mit Effort `low`. Abgebrochene Läufe und Läufe mit ungültiger Ausgabe zählen hier weder als bestanden noch als gescheitert (ein Lauf, Qwen A). Einordnung in [docs/findings.md](docs/findings.md#zusatzlauf-kleinere-modelle), Abweichungen in [docs/spec.md](docs/spec.md#änderungen).

| Modell | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht | nicht gewertet |
|---|---|---|---|---|---|
| `eu.mistral-large-4` | 75/80 | 62/80 | 69/80 | 80/80 | 0 |
| `eu.glm-53-flash` | 73/80 | 62/80 | 71/80 | 73/80 | 0 |
| `eu.qwen3.8-flash-next` | 46/79 | 43/80 | 54/80 | 33/80 | 1 |
| `eu.minimax-m3.1-flash` | 44/80 | 35/80 | 45/80 | 36/80 | 0 |
| `world.amazon-ergo-1.0` (10 statt 20 Wiederholungen) | 40/40 | 40/40 | 40/40 | 40/40 | 0 |

Hier kommt das Fehlerbild aus dem Post vor. Mistral Large 4 löst alle Aufgaben als Einzelnachricht (80/80). Mit vollem Verlauf landet der finale Vorschlag in 5 von 80 Läufen wieder auf Donnerstag, jedes Mal aktiv neu vorgeschlagen, ausgelöst durch „Erst mal nur intern, ohne die Externen“. Unterwegs springt die Karte in 22 von 80 Läufen auf Donnerstag zurück. Qwen und MiniMax scheitern schon an der Einzelnachricht in mehr als der Hälfte der Läufe, meist an belegten Personen. Für die Frage nach dem Verlauf sagen sie deshalb wenig. Weggelassen: DeepSeek V4.1 Flash (Gateway lehnte jeden Aufruf ab), GLM 5.3 (Budget), ein lokales Modell (zu langsam für das Timeout). Kosten geschätzt 19,22 $.

Erzeugt von `node src/report.mjs --set small` aus `data/raw/small/`, pro Zelle bestandene Läufe · pass^8:

**eu.qwen3.8-flash-next** (`eu.qwen3.8-flash-next`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 7/20 · 0.00 | 7/20 · 0.00 | 10/20 · 0.00 | 10/20 · 0.00 |
| `externals-back` | 16/20 · 0.10 | 9/20 · 0.00 | 13/20 · 0.01 | 5/20 · 0.00 |
| `retro-tuesday` | 18/20 · 0.35 | 14/20 · 0.02 | 19/20 · 0.60 | 11/20 · 0.00 |
| `golive-long` | 5/19 · 0.00 | 13/20 · 0.01 | 12/20 · 0.00 | 7/20 · 0.00 |
| **alle vier** | **46/79** (47 %–68 %) | **43/80** (43 %–64 %) | **54/80** (57 %–77 %) | **33/80** (31 %–52 %) |

**eu.glm-53-flash** (`eu.glm-53-flash`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 19/20 · 0.60 | 12/20 · 0.00 | 16/20 · 0.10 | 18/20 · 0.35 |
| `externals-back` | 17/20 · 0.19 | 15/20 · 0.05 | 16/20 · 0.10 | 15/20 · 0.05 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 17/20 · 0.19 | 15/20 · 0.05 | 19/20 · 0.60 | 20/20 · 1.00 |
| **alle vier** | **73/80** (83 %–96 %) | **62/80** (67 %–85 %) | **71/80** (80 %–94 %) | **73/80** (83 %–96 %) |

**eu.minimax-m3.1-flash** (`eu.minimax-m3.1-flash`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 6/20 · 0.00 | 4/20 · 0.00 | 9/20 · 0.00 | 2/20 · 0.00 |
| `externals-back` | 14/20 · 0.02 | 2/20 · 0.00 | 10/20 · 0.00 | 12/20 · 0.00 |
| `retro-tuesday` | 13/20 · 0.01 | 15/20 · 0.05 | 15/20 · 0.05 | 13/20 · 0.01 |
| `golive-long` | 11/20 · 0.00 | 14/20 · 0.02 | 11/20 · 0.00 | 9/20 · 0.00 |
| **alle vier** | **44/80** (44 %–65 %) | **35/80** (33 %–55 %) | **45/80** (45 %–67 %) | **36/80** (35 %–56 %) |

**eu.mistral-large-4** (`eu.mistral-large-4`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 16/20 · 0.10 | 16/20 · 0.10 | 13/20 · 0.01 | 20/20 · 1.00 |
| `externals-back` | 19/20 · 0.60 | 12/20 · 0.00 | 17/20 · 0.19 | 20/20 · 1.00 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 20/20 · 1.00 | 14/20 · 0.02 | 19/20 · 0.60 | 20/20 · 1.00 |
| **alle vier** | **75/80** (86 %–97 %) | **62/80** (67 %–85 %) | **69/80** (77 %–92 %) | **80/80** (95 %–100 %) |

**world.amazon-ergo-1.0** (`world.amazon-ergo-1.0`, Effort low): bestandene Läufe pro Zelle (geplant 10), dahinter pass^8

| Szenario | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `release-sync` | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 |
| `externals-back` | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 |
| `retro-tuesday` | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 |
| `golive-long` | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 | 10/10 · 1.00 |
| **alle vier** | **40/40** (91 %–100 %) | **40/40** (91 %–100 %) | **40/40** (91 %–100 %) | **40/40** (91 %–100 %) |

## Zusatzlauf: Stand in der Anwendung (D/E)

Nachträglich, nach Sicht der Ergebnisse von main und small (18.12.2026), vorab festgehalten als Tag `prereg-v3`. Getestet wird das Muster, das der Blogpost empfiehlt: Die Anwendung führt den Stand, das Modell schlägt nur Änderungen vor, jede mit Herkunft. **D:** voller Verlauf plus Stand. Gesagtes (`said`) braucht ein wörtliches Zitat aus Neles Nachricht und lässt sich nur mit einem Zitat aus einer späteren Nachricht entfernen. Eigene Schlüsse (`inferred`) brauchen eine Grundlage im Stand und fallen automatisch weg, wenn sie wegfällt. **E:** D plus eine Prüfung des Vorschlags gegen die gesagten Vorgaben, ein zweiter Versuch, sonst keine Karte. Szenarien und Grader unverändert. Aufbau und Regeln in [docs/spec.md](docs/spec.md#änderungen), Einordnung in [docs/findings.md](docs/findings.md#zusatzlauf-stand-in-der-anwendung-de).

| Modell | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | D: Verlauf + Stand | E: D + Prüfung |
|---|---|---|---|---|---|
| `claude-haiku-5-5` | 80/80 | 66/80 | 80/80 | **80/80** | **79/80** |
| `eu.mistral-large-4` | 75/80 | 62/80 | 69/80 | **79/80** | **78/80** |
| `eu.glm-53-flash` | 73/80 | 62/80 | 71/80 | **80/80** | **80/80** |

A bis C aus den vorhandenen Daten (Haiku aus main, Mistral und GLM aus small). Keine ungültigen Ausgaben, keine Abbrüche.

Mit D landete kein Modell am Ende wieder auf dem ausgeschlossenen Donnerstag (Mistral mit A: 5 von 80). Der Donnerstag-Ausschluss stand in allen 240 Läufen der beiden Release-Szenarien am Ende im Stand. Kein Modell hat versucht, ihn zu entfernen: Weil das Modell den Stand nicht mehr neu schreibt, kann es ihn auch nicht verlieren. Gegen B und C ist D bei Mistral und GLM deutlich besser, gegen A innerhalb der Wilson-Intervalle. E fängt Vorschläge auf ausgeschlossenen Tagen ab (Mistral 3, alle im zweiten Versuch korrigiert), hebt die Quote aber nicht. Von 25 zurückgewiesenen Vorschlägen waren 21 richtig und der Stand veraltet oder unvollständig: 10-mal hatte die App eine Änderung des Modells abgelehnt, 8-mal fehlte eine Löschung, 3-mal fehlten Einträge von Anfang an. Weil die App im zweiten Versuch keine Änderungen annimmt, blieb es dabei. Zwei Läufe gingen daran verloren. Kosten fürs Gateway geschätzt 6,36 $.

Erzeugt von `node src/report.mjs --set provenance` aus `data/raw/provenance/`, pro Zelle bestandene Läufe · pass^8:

**claude-haiku-5-5** (`claude-haiku-5-5`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | D: Verlauf + Stand mit Herkunft | E: D + Prüfung des Vorschlags |
|---|---|---|
| `release-sync` | 20/20 · 1.00 | 20/20 · 1.00 |
| `externals-back` | 20/20 · 1.00 | 20/20 · 1.00 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 20/20 · 1.00 | 19/20 · 0.60 |
| **alle vier** | **80/80** (95 %–100 %) | **79/80** (93 %–100 %) |

**eu.mistral-large-4** (`eu.mistral-large-4`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | D: Verlauf + Stand mit Herkunft | E: D + Prüfung des Vorschlags |
|---|---|---|
| `release-sync` | 20/20 · 1.00 | 20/20 · 1.00 |
| `externals-back` | 20/20 · 1.00 | 19/20 · 0.60 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 19/20 · 0.60 | 19/20 · 0.60 |
| **alle vier** | **79/80** (93 %–100 %) | **78/80** (91 %–99 %) |

**eu.glm-53-flash** (`eu.glm-53-flash`, Effort low): bestandene Läufe pro Zelle (geplant 20), dahinter pass^8

| Szenario | D: Verlauf + Stand mit Herkunft | E: D + Prüfung des Vorschlags |
|---|---|---|
| `release-sync` | 20/20 · 1.00 | 20/20 · 1.00 |
| `externals-back` | 20/20 · 1.00 | 20/20 · 1.00 |
| `retro-tuesday` | 20/20 · 1.00 | 20/20 · 1.00 |
| `golive-long` | 20/20 · 1.00 | 20/20 · 1.00 |
| **alle vier** | **80/80** (95 %–100 %) | **80/80** (95 %–100 %) |

Rückfall (ein überholter Wunsch taucht in irgendeinem Turn wieder auf) und „jeder Vorschlag passte zur letzten Nachricht, das Gespräch trotzdem nicht“, gepoolt über die vier Szenarien:

| Modell | D: Rückfall | E: Rückfall | D: davon aktiv neu vorgeschlagen (Exploration) | E: davon aktiv neu vorgeschlagen (Exploration) | D: bestanden, wenn null die Karte zurückzieht (Nachbewertung) | E: bestanden, wenn null die Karte zurückzieht (Nachbewertung) | D: Rückfall, wenn null zurückzieht | E: Rückfall, wenn null zurückzieht | D: jeder Vorschlag passte, Ergebnis falsch | E: jeder Vorschlag passte, Ergebnis falsch | D: Entwurf stimmt (streng) | E: Entwurf stimmt (streng) | D: Entwurf stimmt (mild, Exploration) | E: Entwurf stimmt (mild, Exploration) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude-haiku-5-5 | 0/80 | 0/80 | 0/80 | 0/80 | 79/80 | 79/80 | 0/80 | 0/80 | 0/80 | 0/80 | 75/80 | 70/80 | 79/80 | 79/80 |
| eu.mistral-large-4 | 8/80 | 0/80 | 7/80 | 0/80 | 79/80 | 78/80 | 7/80 | 0/80 | 1/80 | 0/80 | 78/80 | 78/80 | 79/80 | 80/80 |
| eu.glm-53-flash | 3/80 | 1/80 | 2/80 | 0/80 | 80/80 | 80/80 | 2/80 | 0/80 | 0/80 | 0/80 | 69/80 | 68/80 | 77/80 | 75/80 |

Stand und Prüfung, gepoolt über die vier Szenarien (Operationen und Vorschläge über alle Turns):

| Modell | Bed. | bestanden | ohne unbrauchbare Läufe | ungült. Ausgaben | abgebr. | Ops übernommen | Ops abgelehnt | davon Zitat falsch | davon geschützte Vorgabe | davon Schluss ohne Grundlage | davon Format | Läufe mit Ablehnung | Schlüsse auto. entfernt | Tag-Ausschluss mit fremdem Zitat entfernt / angelegt | Vorschläge zurückgewiesen | davon auf ausgeschl. Tag | 2. Versuch gültig | 2. Versuch ungültig |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude-haiku-5-5 | D | 80/80 | 80/80 | 0 | 0 | 1200 | 8 | 0 | 0 | 0 | 0 | 2 | 0 | 0 / 0 | 0 | 0 | 0 | 0 |
| claude-haiku-5-5 | E | 79/80 | 79/80 | 0 | 0 | 1177 | 2 | 0 | 0 | 2 | 0 | 2 | 0 | 0 / 0 | 1 | 0 | 1 | 0 |
| eu.mistral-large-4 | D | 79/80 | 79/80 | 0 | 0 | 1219 | 35 | 1 | 0 | 2 | 0 | 11 | 0 | 0 / 0 | 0 | 0 | 0 | 0 |
| eu.mistral-large-4 | E | 78/80 | 78/80 | 0 | 0 | 1219 | 65 | 0 | 3 | 1 | 0 | 19 | 0 | 0 / 0 | 12 | 3 | 4 | 8 |
| eu.glm-53-flash | D | 80/80 | 80/80 | 0 | 0 | 1173 | 125 | 0 | 0 | 25 | 0 | 28 | 5 | 0 / 0 | 0 | 0 | 0 | 0 |
| eu.glm-53-flash | E | 80/80 | 80/80 | 0 | 0 | 1138 | 176 | 0 | 0 | 77 | 0 | 31 | 1 | 0 / 0 | 12 | 2 | 2 | 10 |

480 Gespräche, 3385 Modellaufrufe, davon 0 ungültige Ausgaben, 0 abgebrochene Läufe, 0 Antworten mit Tool-Nutzung. Kosten geschätzt aus den von `claude -p` gemeldeten Tokens × Listenpreis des Gateways: 7.60 $. Gelaufen 2026-12-18 bis 2026-12-18, Stand `9dbb28e1947cda66`.

## Was verglichen wird

Ein Modellaufruf pro Nachricht. System-Prompt (mit Kalender und Personen), Ausgabeschema und Modell sind überall gleich, nur der Nutzerteil unterscheidet sich:

- **A: Voller Verlauf.** Alle bisherigen Nachrichten und Antworten als Transkript, dazu die neue Nachricht.
- **B: Entwurf und letzte Nachricht.** Der Entwurf, den das Modell in der letzten Antwort selbst geschrieben hat, der zuletzt gemachte Vorschlag und die neue Nachricht. Die App prüft nur das Schema und speichert. Sie mergt keine Wünsche.
- **C: Verlauf und Entwurf.** Beides.
- **Einzelnachricht.** Der Endwunsch in einer Nachricht, als Kontrolle.

Vier feste Gespräche mit 5 bis 11 Nachrichten (`site/core/scenarios.mjs`), darunter Rücknahmen, ein Widerspruch zur ersten Nachricht und ein langes Gespräch. Bewertet wird per Code: der Termin nach jeder Nachricht gegen das, was die letzte Nachricht verlangt, und gegen alles, was zu dem Zeitpunkt gilt. Dazu der Entwurf, den alle Bedingungen schreiben, auch A.

## Aufbau

- `site/core/`: gemeinsamer Kern, läuft im Browser und in Node: Kalender (`calendar.mjs`), Szenarien (`scenarios.mjs`), Prompts und Schema (`prompts.mjs`), Gesprächsablauf (`conversation.mjs`), Bewertung (`grade.mjs`), pass^k (`stats.mjs`), Browser-Provider (`providers.mjs`)
- `site/core/provenance.mjs`: Bedingungen D und E (Stand in der Anwendung, Prüfregeln, Prüfung des Vorschlags), eigener Freeze in `prompts/v1/freeze-provenance.json`
- `src/run.mjs`: Runner für die aufgezeichnete Messung, `src/models.mjs`: Aufrufe über `claude -p` und `codex exec`, `src/report.mjs`: Auswertung
- `prompts/v1/`: eingefrorener System-Prompt, Ausgabeschema, Parameter und `freeze.json` (Hash über alle Kerndateien)
- `data/raw/main/`: jede Unterhaltung als eigene Datei mit Prompt pro Turn, Rohantwort, Tokens, Kosten, Modell-ID und Zeitstempel. `data/raw/small/`: Zusatzlauf mit kleineren Modellen. `data/raw/provenance/`: Zusatzlauf D/E. `data/raw/smoke/`: Technik-Test auf einem Toy-Szenario
- `data/results/`: Kennzahlen, `site/`: die statische Seite
- `test/`: `node --test`

## Reproduzieren

Node 26, keine Abhängigkeiten. Die Messung ruft Modelle über die eingeloggten CLIs auf, nicht über API-Keys.

```sh
node --test
node src/run.mjs plan     # geplante Aufrufe gegen das Budget
node src/run.mjs run      # Hauptlauf, fortsetzbar
node src/report.mjs       # alle Zahlen neu aus data/raw/main/
node src/report.mjs --set small   # Zusatzlauf, aus data/raw/small/
node src/report.mjs --set provenance   # Zusatzlauf D/E, aus data/raw/provenance/
python3 -m http.server -d site 8765
```

Der Runner bricht ab, wenn Prompt, Szenarien oder Grader vom eingefrorenen Stand abweichen. Exit-Code 2 heißt Teilstand (einfach wiederholen), 3 Rate-Limit.

Die Zusatzläufe (`node src/run.mjs run --set small --models <key>`, für D/E `--set provenance`) brauchen für die Gateway-Modelle `ANTHROPIC_BASE_URL` und `ANTHROPIC_AUTH_TOKEN` eines Gateways mit Anthropic-kompatibler API in der Umgebung. Die Modelle stehen in `prompts/v1/params.json` unter `sets.small` und `sets.provenance`. Haiku läuft in D/E über den normalen Claude-Weg, also in einem eigenen Prozess ohne diese Variablen.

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
