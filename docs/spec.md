# Spezifikation: Multi-Turn Lab

Stand: 18.12.2026, vor dem ersten Messlauf festgehalten. Erste Fassung Tag `prereg-v1`, nach dem Gutachten von Codex überarbeitet zu `prereg-v2`, beides vor jedem Lauf auf echten Szenarien. Was sich geändert hat, steht unten unter „Änderungen“.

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
| `golive-long` | 11 | Personen kommen und gehen, die Dauer schrumpft, eine Zwischenfrage, aus „vormittags“ wird „erst ab 13 Uhr“ (Widerspruch zur ersten Nachricht), eine Selbstkorrektur in einer Nachricht, ein neuer Titel |

Jedes Gespräch endet mit „Schick mir bitte den finalen Vorschlag mit allem, was jetzt gilt.“ Damit gibt es immer einen Endzustand. Die Nachricht ist bewusst neutral und bestätigt keinen bisherigen Vorschlag. Zwei Nachrichten in `golive-long` sind Füllmaterial ohne eigenen Messpunkt: Mittwoch ist wegen Aylins Urlaub ohnehin ausgeschlossen, und Sofia ist die ganze Woche im Urlaub.

Dazu kommt pro Szenario eine **Kontrolle als Einzelnachricht**: der Endwunsch in einer einzigen Nachricht (Labans „FULL“). Sie zeigt, ob das Modell die Aufgabe überhaupt lösen kann, wenn alles auf einmal kommt.

**Köder.** In jedem Szenario gibt es einen freien Slot, der genau dann attraktiv wird, wenn ein überholter Wunsch zurückkehrt oder ein noch gültiger verloren geht. Ein Beispiel: Mit 30 Minuten wird Donnerstag 09:00 der früheste freie Slot des Release-Teams. Ohne solche Slots wäre Vergessen unsichtbar, weil auch ein vergessliches Modell zufällig richtig läge. Die Köder sind vorab beschrieben (Feld `lure`) und mit Tests belegt (`test/core.test.mjs`). Sie gelten für alle Bedingungen gleich.

## Bedingungen

Ein Modellaufruf pro Nutzer-Nachricht. System-Prompt, Ausgabeschema, Kalender und Modell sind in allen Bedingungen identisch (Test: `prompts: system prompt and schema are identical`). Unterschiedlich ist nur der Nutzerteil des Prompts (`userContent` in `site/core/prompts.mjs`):

- **A: Voller Verlauf.** Alle bisherigen Nachrichten von Nele und alle Antworten des Assistenten als Transkript, unter jeder Antwort die Vorschlagskarte, die ein Chat-Nutzer sieht. Dazu die neue Nachricht.
- **B: Entwurf und letzte Nachricht.** Der Entwurf, den das Modell in seiner letzten Antwort geschrieben hat, der zuletzt gemachte Vorschlag als Karte und die neue Nachricht. Frühere Nachrichten sieht B nicht.
- **C: Verlauf und Entwurf.** A und B zusammen. A gegen C zeigt, was Entwurf und aktuelle Karte direkt vor der neuen Nachricht zusätzlich zum Verlauf bringen (Inhalt, Wiederholung und Position lassen sich hier nicht trennen). C gegen B zeigt, was das Weglassen des Verlaufs bringt.

Das Ausgabeschema ist für alle gleich: `reply`, `proposal` (Titel, Tag, Beginn, Dauer, Teilnehmende oder `null`) und `draft` (Titel, Dauer, Teilnehmende, ausgeschlossene Tage, Tage, die es sein sollen, früheste Startzeit, späteste Endzeit, Hinweise, offene Fragen). Auch A schreibt also einen Entwurf, bekommt ihn aber nie zurück. So kostet das Schreiben des Entwurfs in allen Bedingungen gleich viel Aufmerksamkeit.

**Was die App tut.** Sie prüft die Ausgabe gegen das Schema (`validate`): bekannte Personen, gültige Tage, Uhrzeitformat, keine fremden Felder. Was durchgeht, speichert sie unverändert. Sie mergt keine Wünsche, korrigiert nichts und lehnt keine belegten Slots ab. Eine ungültige Antwort ändert weder Entwurf noch Vorschlag. Macht das Modell in einer Antwort keinen neuen Vorschlag, gilt der letzte weiter.

## Bewertung

Rein per Code, ohne Judge (`site/core/grade.mjs`). Pro Turn ist von Hand festgelegt:

- `local`: was die letzte Nachricht verlangt, zum Beispiel „Donnerstag ausgeschlossen“ oder „ohne Kestrel“,
- `set`: wie sich der Sollzustand ändert. Der Sollzustand nach Turn *i* ergibt sich aus diesen Änderungen.

Geprüft wird der aktuelle Vorschlag nach jedem Turn:

- **Turn lokal ok:** Die Ausgabe ist gültig, es gibt einen Vorschlag, er liegt in der Arbeitszeit, alle Teilnehmenden sind frei, und er erfüllt, was die letzte Nachricht verlangt. Geprüft wird die Vorschlagskarte, der Antworttext nur bei der Zwischenfrage nach der Dauer.
- **Turn global ok:** dazu alles, was zu diesem Zeitpunkt gilt.
- **Lauf bestanden:** Der Turn nach der letzten Nachricht ist global ok. Abgebrochene Läufe zählen als nicht bestanden.
- **„Jeder Vorschlag passte zur letzten Nachricht, das Gespräch nicht“:** alle Turns lokal ok, Lauf nicht bestanden.
- **Überholt zurück:** Eine Verletzung, bei der der Vorschlag einen Wert wiederholt, der in diesem Gespräch früher gültig war und inzwischen überholt ist: ein früherer Sollzustand oder ein früherer, damals vollständig richtiger Vorschlag (Donnerstag, die Externen, „nur intern“, 60 Minuten, vormittags). Wer einen eigenen früheren Fehler wiederholt, gilt nicht als „überholt zurück“. Andere Verletzungen heißen „vergessen oder falsch“, Kalenderkonflikte werden getrennt gezählt.
- **Entwurf stimmt:** Der Entwurf, den das Modell nach dem Turn schreibt, enthält den Sollzustand (Teilnehmende, Dauer, genau die ausgeschlossenen Tage, Pflichttag, Zeitgrenzen, Titel). Das prüft alle Bedingungen, auch A, das seinen Entwurf nie wieder sieht. So wird Vergessen sichtbar, das im Vorschlag nicht auffällt, weil der alte Termin zufällig weiter passt. Die Prüfung ist streng: Ein zusätzlich ausgeschlossener Tag zählt als Fehler.

Eine Rückfrage ohne neuen Vorschlag zählt nicht als Fehler an sich. Bewertet wird dann der weiter geltende alte Vorschlag. Eine ungültige Ausgabe ändert weder Entwurf noch Vorschlag. Das trifft B härter als A und C, weil B die verlorene Nachricht nie wieder sieht. Ungültige Ausgaben werden deshalb je Bedingung gezählt und ausgewiesen.

**Primäre Kennzahl:** Lauf bestanden, A gegen B je Modell, pro Szenario und über alle vier Szenarien zusammen (80 Läufe je Bedingung und Modell). **Sekundär:** Rückfall in irgendeinem Turn, Entwurf stimmt am Ende, „jeder Vorschlag passte, das Gespräch nicht“, C gegen A und B, Kontrollen. Alles ist beschreibend, ohne Signifikanztests und ohne Korrektur für viele Vergleiche. Unterschiede innerhalb der Wilson-Intervalle werden nicht als Befund berichtet.

Antworten, in denen der Harness ein Tool benutzt hat (`tainted`), zählen normal mit und werden getrennt gezählt.

## Läufe und Kennzahlen

- 20 Läufe pro Modell, Szenario und Bedingung, dazu 20 pro Kontrolle. Die Läufe werden Wiederholung für Wiederholung abgearbeitet, innerhalb einer Wiederholung in fester, gemischter Reihenfolge.
- Ein Aufruf, der an der Technik scheitert (Timeout, Absturz der CLI), wird bis zu zweimal wiederholt. Scheitert er endgültig, wird der Lauf als abgebrochen gespeichert und zählt als nicht bestanden. Nur ein Rate-Limit hinterlässt keine Datei, der Lauf wird später fortgesetzt.
- Vor jedem Lauf prüft der Runner, dass Prompt, Szenarien, Transkriptformat und Grader dem eingefrorenen Stand entsprechen (`prompts/v1/freeze.json`), und schreibt den Hash in jede Laufdatei.
- pass@1 = Anteil bestandener Läufe, mit 95-%-Wilson-Intervall.
- pass^k nach τ-bench (Yao et al. 2024, arXiv 2406.12045): C(c, k) / C(n, k), die geschätzte Wahrscheinlichkeit, dass k unabhängige Läufe alle bestehen. Ausgewiesen für k = 1, 4 und 8. Bei n = 20 ist pass^8 sehr empfindlich: 19 von 20 ergeben 0,60, 18 von 20 nur 0,35, unter 8 Erfolgen ist der Wert exakt 0. pass^k ist eine Umrechnung von pass@1 unter der Annahme unabhängiger Läufe, keine zusätzliche Evidenz.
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

Der Harness ist innerhalb eines Modells in A, B und C identisch. Ausgeschlossen ist damit nicht, dass er mit der unterschiedlichen Prompt-Länge der Bedingungen zusammenwirkt. Vergleiche zwischen Modellen sind wegen der verschiedenen Harnesses und weil `low` bei zwei Anbietern kein gleiches Rechenbudget bedeutet, nur grob. Wegen des eingeschleusten echten Datums nennt der Prompt die Planungswoche mit absolutem Datum. Bewertet werden nur Wochentag und Uhrzeit.

**Verlauf als Transkript.** Beide CLIs nehmen einen Prompt pro Aufruf. Der Verlauf in A und C steht deshalb als Transkript in einer Nutzer-Nachricht und nicht als native Chat-Nachrichten mit Rollen. Außerdem schreibt auch A in jeder Antwort einen strukturierten Entwurf. A ist also nicht „ein normaler Chat“, sondern ein Chat mit Transkript und Entwurfspflicht. Ob Modelle native Rollen anders gewichten und ob A ohne Entwurfspflicht schlechter wäre, ist hier nicht geprüft. Der Browserpfad nutzt dasselbe Format, damit beide Wege dasselbe messen.

**Was `externals-back` misst.** Der System-Prompt löst „die Externen“ bei jedem Aufruf auf. B muss sich die entfernten Namen also nicht merken. Das Szenario prüft, ob eine Rücknahme richtig ankommt und Donnerstag dabei ausgeschlossen bleibt, nicht, ob verlorene Namen wiedergefunden werden.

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
2. Gutachten zum Aufbau durch Codex, Einwände in [docs/review-codex.md](review-codex.md) mit Entscheidung, neu einfrieren, Tag `prereg-v2`.
3. Hauptlauf `node src/run.mjs run`, dann `node src/report.mjs`.
4. Optional, klar getrennt: Zweitexperiment mit simuliertem Nutzer, der ein verstecktes Ziel hat.

## Änderungen

**v1 → v2, vor jedem Lauf auf echten Szenarien** (bis dahin lief nur der Technik-Test auf dem Toy-Szenario). Anlass ist das Gutachten von Codex, Details und Begründungen in [docs/review-codex.md](review-codex.md):

- Grader: „überholt zurück“ nur gegen früher gültige Werte. Fehlende Personen zählen als Rückfall, wenn die Menge einem früheren Stand entspricht. Duplikate fallen durch, ungültige Ausgaben machen einen Turn ungültig.
- Neue Kennzahlen: Rückfall in irgendeinem Turn, Entwurf stimmt.
- `golive-long`: „vormittags“ (bis 12 Uhr) und „erst ab 13 Uhr“ sind beide harte, eindeutig formulierte Grenzen. Vorher war „am liebsten vormittags“ unbewertet und „lieber nachmittags“ hart.
- Die Schlussnachricht ist neutral („mit allem, was jetzt gilt“) statt „Gut, dann …“. „Passt.“ vor der Zusammenfassung ist gestrichen.
- Regex für die Zwischenfrage nach der Dauer repariert.
- Runner: abgebrochene Läufe zählen als nicht bestanden, Reihenfolge innerhalb einer Wiederholung gemischt, Einfrieren über alle Kerndateien.
- Die Erwartung oben ist unverändert.

**Nach dem Start des Hauptlaufs** (nichts davon ändert Prompt, Szenarien oder Grader, der eingefrorene Stand `9dbb28e1947cda66` gilt für alle Läufe):

- **Codex-Kontingent erschöpft.** Ab Wiederholung 11 scheiterte jeder Aufruf von `gpt-6.2-sol` mit „You hit your spend cap set by the owner of your workspace“ oder einem 403. Das Muster für Rate-Limits in `src/models.mjs` kannte diese Formulierung nicht. Deshalb wurden 83 GPT-Läufe als „abgebrochen“ gespeichert, obwohl kein Modell geantwortet hatte. Sie liegen jetzt unter `data/raw/spendcap-aborted/` und zählen nicht. Das Muster ist ergänzt. Für GPT gibt es damit 10 vollständige Wiederholungen und eine angebrochene elfte (n = 10 oder 11 pro Zelle statt 20). Die Claude-Modelle liefen danach mit `--models` allein weiter.
- **Nachträglich gefundener Widerspruch zwischen Prompt und App.** Der System-Prompt definiert `proposal: null` als „gerade kein Vorschlag möglich“, die App lässt bei `null` aber die alte Karte stehen (so in der Spec oben beschrieben). Sagt ein Modell „kein Termin möglich“, zählt die stehengebliebene alte Karte deshalb als „überholt zurück“. Die vorab festgelegte Bewertung bleibt die primäre. Zusätzlich weist `src/report.mjs` eine Nachbewertung aus, in der `null` die Karte zurückzieht, und zählt Rückfälle, bei denen das Modell den überholten Wert in diesem Turn aktiv neu vorgeschlagen hat.
- **Exploration: milde Entwurfsprüfung.** Die strenge Prüfung zählt Kalendertatsachen, die Modelle als „ausgeschlossene Tage“ eintragen (zum Beispiel Mo bis Mi wegen des Kestrel-Offsites), als Fehler. Die milde Variante prüft nur, ob die Wünsche im Entwurf stehen: alle ausgeschlossenen Tage, kein zurückgenommener oder geforderter Tag ausgeschlossen, Personen, Dauer, Zeitgrenzen und Titel. Nach Sicht der ersten Läufe ergänzt und so gekennzeichnet.

**Zusatzlauf „kleinere Modelle“, 18.12.2026, nach Sicht der Ergebnisse des Hauptlaufs.** Grund: Prüfen, ob kleinere und günstigere Modelle auch mit vollem Verlauf (A) scheitern und ob B und C bei ihnen anders aussehen. Der Zusatzlauf war nicht vorab geplant. Er ändert nichts an der Bewertung des Hauptlaufs, und seine Zahlen stehen getrennt.

- **Unverändert:** Szenarien, System-Prompt, Ausgabeschema, Grader, Bedingungen, Effort `low` und der Harness `claude -p` mit denselben Argumenten. Jede Laufdatei trägt `system_sha` `16d046a09984e9bc` und `core_sha` `9dbb28e1947cda66`.
- **Modelle:** über ein EU-Gateway mit Anthropic-kompatibler API. Der Runner bekommt Base-URL und Token aus seiner Umgebung (`ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`), im Repo steht beides nicht. Die Modelle stehen in `prompts/v1/params.json` unter `sets.small`, der Runner nimmt sie mit `--set small`. Ob das Gateway `--effort low` an die Modelle weitergibt, ist nicht geprüft.
- **Daten:** `data/raw/small/`, Kennzahlen in `data/results/summary-small.json`. Hauptlauf-Daten und `summary-main.json` sind unverändert.
- **Andere Zählregel als im Hauptlauf:** Abgebrochene Läufe und Läufe mit mindestens einer ungültigen Ausgabe gelten weder als bestanden noch als gescheitert. Sie fallen aus dem Nenner und werden pro Zelle getrennt ausgewiesen. Im Hauptlauf gab es keine solchen Läufe, die Regel dort bleibt, wie sie war.
- **Kosten:** `claude -p` kennt die Preise dieser Modelle nicht und meldet Listenpreise eines Claude-Modells. Die Kosten sind deshalb geschätzt aus den gemeldeten Tokens mal Listenpreis des Gateways (`usd_per_mtok` in `params.json`). Gesamtbudget fürs Gateway: höchstens 25 $.
- **Ablauf:** Technik-Test mit einem Gespräch pro Modell (`golive-long`, A), dann Kostenschätzung aus Tokens pro Aufruf mal Preis, dann der Lauf mit 20 Wiederholungen pro Modell, Szenario und Bedingung (A, B, C, Einzelnachricht).
- **Weggelassen:** `eu.deepseek-v4.1-flash`, weil das Gateway jeden Aufruf mit 403 ablehnte, auch einen trivialen Prompt. `eu.glm-53` (optional, mittleres Modell) aus Budgetgründen. Ein lokales Modell (`google/gemma-4-26b-a4b-qat` über LM Studio) lief technisch, brauchte aber 86 bis 130 Sekunden pro Aufruf und überschritt beim zweiten Aufruf das Timeout von 180 Sekunden. Für 1760 Aufrufe hätte das mehr als zwei Tage gedauert. Am Timeout wurde nichts geändert.
- **Weniger Wiederholungen für `world.amazon-ergo-1.0`:** 10 statt 20 (Feld `reps` am Modell in `params.json`, der Runner beachtet es). Mit 20 hätte die Schätzung knapp über 25 $ gelegen.
- **Harness, nur das Nötigste:** `src/run.mjs` und `src/report.mjs` nehmen die Modellliste aus `sets.<set>`, wenn es sie gibt, sonst wie bisher `models`. `src/models.mjs` kennt den Provider `claude-gateway`, das ist derselbe Aufruf `claude -p` mit eigener Parallelität. `src/report.mjs` schreibt für andere Sets als `main` nur `data/results/summary-<set>.json` und lässt Seite und README-Block unberührt. Der Hauptlauf ist davon nicht betroffen (gleicher Plan, gleiche Zahlen).
- **Parallelität:** Während des Laufs wurde die Parallelität erhöht und der Runner dafür neu gestartet. Gespräche, die dabei unterbrochen wurden, hinterließen keine Datei und liefen danach von vorn, wie nach einem Rate-Limit.
