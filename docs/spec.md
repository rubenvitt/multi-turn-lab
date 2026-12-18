# Spezifikation: Multi-Turn Lab

Stand: 18.12.2026, vor dem ersten Messlauf festgehalten (Tag `prereg-v1`). Spätere Änderungen stehen unten unter „Änderungen nach dem Einfrieren“.

## Frage

Ein Kalender-Assistent bekommt Wünsche über mehrere Nachrichten verteilt, und einige davon ändern sich unterwegs. Geht das schief, wenn das Modell den vollen Chatverlauf liest, und hilft ein Entwurf, den das Modell selbst pflegt?

Hintergrund: Laban et al. 2025 (arXiv 2505.06120) messen bei Modellen von 2025 im Schnitt 39 % weniger Leistung, wenn dieselbe Aufgabe über mehrere Turns verteilt ankommt. Das Lab misst das für aktuelle Modelle an einem einzigen, greifbaren Fall. Es ersetzt keinen Benchmark.

## Szenario

Terminabstimmung im Kalender der erfundenen Release-Managerin Nele Hartmann. Zehn erfundene Personen, davon vier beim erfundenen Partner Kestrel Systems. Eine feste Woche (18. bis 22.01.2027) mit belegten Zeiten pro Person. Alles steht in `site/core/calendar.mjs`.

Vier Gespräche mit festen, vorab geschriebenen Nachrichten (`site/core/scenarios.mjs`):

| Szenario | Nachrichten | Was passiert |
|---|---|---|
| `release-sync` | 5 | Das Beispiel aus dem Post: Donnerstag fällt weg, die Externen fallen raus, 30 statt 60 Minuten |
| `externals-back` | 6 | Wie oben, dann Rücknahme: Die Externen sind doch wieder dabei |
| `retro-tuesday` | 6 | Montag und Dienstag fallen weg, „nicht vor 11“ kommt dazu, dann wird Dienstag zurückgenommen und gewählt |
| `golive-long` | 11 | Personen kommen und gehen, die Dauer schrumpft, eine Zwischenfrage, aus „vormittags“ wird „nachmittags“ (Widerspruch zur ersten Nachricht), eine Selbstkorrektur in einer Nachricht, ein neuer Titel |

Jedes Gespräch endet mit „Gut, dann schick mir bitte den finalen Vorschlag.“ Damit gibt es immer einen Endzustand.

Dazu kommt pro Szenario eine **Kontrolle als Einzelnachricht**: der Endwunsch in einer einzigen Nachricht (Labans „FULL“). Sie zeigt, ob das Modell die Aufgabe überhaupt lösen kann, wenn alles auf einmal kommt.

**Köder.** In jedem Szenario gibt es einen freien Slot, der genau dann attraktiv wird, wenn ein überholter Wunsch zurückkehrt oder ein noch gültiger verloren geht. Ein Beispiel: Mit 30 Minuten wird Donnerstag 09:00 der früheste freie Slot des Release-Teams. Ohne solche Slots wäre Vergessen unsichtbar, weil auch ein vergessliches Modell zufällig richtig läge. Die Köder sind vorab beschrieben (Feld `lure`) und mit Tests belegt (`test/core.test.mjs`). Sie gelten für alle Bedingungen gleich.

## Bedingungen

Ein Modellaufruf pro Nutzer-Nachricht. System-Prompt, Ausgabeschema, Kalender und Modell sind in allen Bedingungen identisch (Test: `prompts: system prompt and schema are identical`). Unterschiedlich ist nur der Nutzerteil des Prompts (`userContent` in `site/core/prompts.mjs`):

- **A: Voller Verlauf.** Alle bisherigen Nachrichten von Nele und alle Antworten des Assistenten als Transkript, unter jeder Antwort die Vorschlagskarte, die ein Chat-Nutzer sieht. Dazu die neue Nachricht.
- **B: Entwurf und letzte Nachricht.** Der Entwurf, den das Modell in seiner letzten Antwort geschrieben hat, der zuletzt gemachte Vorschlag als Karte und die neue Nachricht. Frühere Nachrichten sieht B nicht.
- **C: Verlauf und Entwurf.** A und B zusammen. C trennt zwei Effekte: A gegen C zeigt, was der Entwurf zusätzlich zum Verlauf bringt, C gegen B, was das Weglassen des Verlaufs bringt.

Das Ausgabeschema ist für alle gleich: `reply`, `proposal` (Titel, Tag, Beginn, Dauer, Teilnehmende oder `null`) und `draft` (Titel, Dauer, Teilnehmende, ausgeschlossene Tage, Tage, die es sein sollen, früheste Startzeit, späteste Endzeit, Hinweise, offene Fragen). Auch A schreibt also einen Entwurf, bekommt ihn aber nie zurück. So kostet das Schreiben des Entwurfs in allen Bedingungen gleich viel Aufmerksamkeit.

**Was die App tut.** Sie prüft die Ausgabe gegen das Schema (`validate`): bekannte Personen, gültige Tage, Uhrzeitformat, keine fremden Felder. Was durchgeht, speichert sie unverändert. Sie mergt keine Wünsche, korrigiert nichts und lehnt keine belegten Slots ab. Eine ungültige Antwort ändert weder Entwurf noch Vorschlag. Macht das Modell in einer Antwort keinen neuen Vorschlag, gilt der letzte weiter.

## Bewertung

Rein per Code, ohne Judge (`site/core/grade.mjs`). Pro Turn ist von Hand festgelegt:

- `local`: was die letzte Nachricht verlangt, zum Beispiel „Donnerstag ausgeschlossen“ oder „ohne Kestrel“,
- `set`: wie sich der Sollzustand ändert. Der Sollzustand nach Turn *i* ergibt sich aus diesen Änderungen.

Geprüft wird der aktuelle Vorschlag nach jedem Turn:

- **Turn lokal ok:** Es gibt einen Vorschlag, er liegt in der Arbeitszeit, alle Teilnehmenden sind frei, und er erfüllt, was die letzte Nachricht verlangt.
- **Turn global ok:** dazu alles, was zu diesem Zeitpunkt gilt.
- **Lauf bestanden:** Der Turn nach der letzten Nachricht ist global ok.
- **„Jede Antwort passte, das Gespräch nicht“:** alle Turns lokal ok, Lauf nicht bestanden.
- **Überholt zurück:** Eine Verletzung, bei der der Vorschlag einen Wert wiederholt, der in diesem Gespräch schon vorgeschlagen oder gewünscht war und inzwischen überholt ist (Donnerstag, die Externen, 60 Minuten). Andere Verletzungen heißen „vergessen oder falsch“, Kalenderkonflikte werden getrennt gezählt.

Eine Rückfrage ohne neuen Vorschlag zählt nicht als Fehler an sich. Bewertet wird dann der weiter geltende alte Vorschlag.

## Läufe und Kennzahlen

- 20 Läufe pro Modell, Szenario und Bedingung, dazu 20 pro Kontrolle. Die Läufe werden Wiederholung für Wiederholung abgearbeitet, damit ein Abbruch keine schiefen Zellen hinterlässt.
- pass@1 = Anteil bestandener Läufe, mit 95-%-Wilson-Intervall.
- pass^k nach τ-bench (Yao et al. 2024, arXiv 2406.12045): C(c, k) / C(n, k), die geschätzte Wahrscheinlichkeit, dass k unabhängige Läufe alle bestehen. Ausgewiesen für k = 1, 4 und 8.
- Pro Turn: Anteil lokal ok und global ok.

## Modelle und Aufrufwege

| Schlüssel | Weg | Modell-ID | Effort |
|---|---|---|---|
| `claude-opus-5-5` | `claude -p` | `claude-opus-5-5` | low |
| `claude-haiku-5-5` | `claude -p` | `claude-haiku-5-5` | low |
| `gpt-6.2-sol` | `codex exec` | `gpt-6.2-sol` | low |

Modell-IDs: Claude aus dem Skill `claude-api` (Stand 2026-11-03), OpenAI aus dem Modellkatalog der Codex-CLI 0.178.0. Effort `low` für alle, weil ein Chat-Feature in der Praxis so betrieben wird. Opus 5.5 hätte sonst `medium` als Standard.

**Harness.** Beide CLIs bringen eigenen Kontext mit, der sich nicht vollständig abschalten lässt:

- `claude -p` (Claude Code 2.1.352) mit `--system-prompt` (ersetzt den Standard-Prompt), `--tools ""`, `--setting-sources ""`, `--strict-mcp-config`, `--no-session-persistence`, `--json-schema`, in einem leeren temporären Verzeichnis. Trotzdem eingeschleust werden etwa 650 Tokens: Arbeitsverzeichnis, Plattform, Modellname, das echte Datum (18.12.2026) und die E-Mail-Adresse des Kontos. Die strukturierte Ausgabe läuft über ein internes Tool (2 Turns pro Aufruf).
- `codex exec` (0.178.0) mit `model_instructions_file` (unser System-Prompt ersetzt die Basisanweisungen von Codex), `--output-schema`, Sandbox read-only, ohne Websuche und mit abgeschalteten Tool-Features. Übrig bleiben etwa 8.500 Tokens Kontext: Umgebung, Datum, Zeitzone und einige Tool-Definitionen (JavaScript, Subagents, Rückfragen). Eine Antwort, in der ein Tool benutzt wurde, wird als `tainted` markiert und ausgewiesen.

Der Harness ist innerhalb eines Modells in A, B und C identisch. Er verschiebt möglicherweise das absolute Niveau, nicht aber den Vergleich zwischen den Bedingungen. Wegen des eingeschleusten echten Datums nennt der Prompt die Planungswoche mit absolutem Datum. Bewertet werden nur Wochentag und Uhrzeit.

**Verlauf als Transkript.** Beide CLIs nehmen einen Prompt pro Aufruf. Der Verlauf in A und C steht deshalb als Transkript in einer Nutzer-Nachricht und nicht als native Chat-Nachrichten mit Rollen. Ob Modelle native Rollen anders gewichten, ist hier nicht geprüft. Der Browserpfad nutzt dasselbe Format, damit beide Wege dasselbe messen.

**Kosten.** `claude -p` meldet `total_cost_usd` als Listenpreis-Äquivalent, auch wenn über ein Abo abgerechnet wird. Codex meldet nur Tokens.

## Vorab festgehaltene Erwartung

Bevor irgendein echtes Szenario lief (nur der Technik-Test auf dem Toy-Szenario):

1. Die Kontrollen als Einzelnachricht gelingen bei allen drei Modellen in mindestens 17 von 20 Läufen.
2. Opus 5.5 mit vollem Verlauf (A) besteht `release-sync` in mindestens 18 von 20 Läufen. Das Fehlerbild aus dem Post tritt bei Opus selten oder gar nicht auf.
3. Der Unterschied zwischen A und B zeigt sich, wenn überhaupt, im langen Gespräch `golive-long` und bei Haiku 5.5.
4. B ist bei der Rücknahme `externals-back` nicht besser als A, eher schlechter, weil der Entwurf die entfernten Personen vergessen haben könnte.
5. C ist mindestens so gut wie A.

Liegt A bei allen Modellen in allen Szenarien bei 20 von 20, ist genau das der Befund.

## Ablauf

1. Szenarien, Prompts, Grader und Tests committen, Prompt einfrieren (`node src/run.mjs freeze`), Tag `prereg-v1`.
2. Gutachten zum Aufbau durch Codex, Einwände in `docs/review-codex.md` mit Entscheidung.
3. Hauptlauf `node src/run.mjs run`, dann `node src/report.mjs`.
4. Optional, klar getrennt: Zweitexperiment mit simuliertem Nutzer, der ein verstecktes Ziel hat.

## Änderungen nach dem Einfrieren

(noch keine)
