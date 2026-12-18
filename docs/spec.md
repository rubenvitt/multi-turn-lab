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

**Zusatzlauf „Stand in der Anwendung“ (Bedingungen D und E), 18.12.2026, nach Sicht der Ergebnisse von main und small.** Vor dem ersten echten Lauf festgehalten, Tag `prereg-v3`. Der Lauf war nicht Teil der ursprünglichen Planung. Er ändert nichts an Bewertung und Zahlen von main und small.

*Frage.* In B und C schreibt das Modell jede Runde den ganzen Entwurf neu, und die App speichert ihn ungeprüft. Gescheitert ist das an zwei Stellen: Haiku speichert Schlüsse als Vorgaben (aus „vormittags“ wird „Donnerstag ausgeschlossen“), Mistral Large 4 und GLM 5.3 Flash streichen den Donnerstag-Ausschluss selbst aus dem Entwurf. Getestet wird das Gegenmuster: Die Anwendung führt den Stand, das Modell schlägt nur Änderungen vor, jede mit Herkunft, und die Anwendung prüft sie.

*Bedingungen.*

- **D: Verlauf + Stand mit Herkunft.** Das Modell sieht den vollen Verlauf wie in A und dazu den aktuellen Stand, den die App führt. Statt eines Entwurfs liefert es Änderungsoperationen. Den Vorschlag (Tag, Uhrzeit, Teilnehmende) macht weiter das Modell, die App speichert ihn wie in A–C ungeprüft.
- **E: D + Prüfung des Vorschlags.** Wie D. Zusätzlich prüft die App den Vorschlag gegen Neles Vorgaben im Stand. Verstößt er, geht er genau einmal mit konkreter Fehlermeldung zurück. Ist auch der zweite Versuch ungültig, gibt es keinen Vorschlag, und der Turn zählt als gescheitert. Kalenderkonflikte prüft die App nicht.

Code: `site/core/provenance.mjs`, Tests: `test/provenance.test.mjs`. Vor dem Tag lief ein Technik-Test auf dem Toy-Szenario (je Modell und Bedingung ein Gespräch, `data/raw/smoke-provenance/`) und ein Gutachten von Codex zum Aufbau ([docs/review-codex.md](review-codex.md), Abschnitt D/E). Beides hat den Aufbau noch verändert, vor dem ersten Lauf auf echten Szenarien. Eingefroren in `prompts/v1/freeze-provenance.json` (Hash über `provenance.mjs` und den D/E-Prompt), der eingefrorene v1-Kern (`9dbb28e1947cda66`) ist unverändert. Jede Laufdatei trägt `core_sha`, `provenance_sha` und `system_state_sha`.

*Stand.* Eine Liste von Einträgen, jeder mit Feld, Wert und Herkunft. Felder: `participants`, `excluded_days`, `required_days` (Listen, ein Eintrag pro Person oder Tag) und `duration_min`, `earliest_start`, `latest_end`, `title` (Einzelwerte). Kennung (`id`) eines Eintrags: `participants:Ben Okafor`, `excluded_days:Do` oder der Feldname bei Einzelwerten. Herkunft `said` mit Nachrichtennummer und Zitat, `inferred` mit Begründung und `based_on` (Kennungen der Einträge, auf die sich der Schluss stützt). Im Prompt steht der Stand als JSON, getrennt nach `said` und `inferred`.

*Operationen.* `add` (Listeneintrag), `set` (Einzelwert), `remove`. `add` auf einem Einzelwert gilt als `set`, `set` auf einer Liste als `add`, damit die Wortwahl allein keine Ablehnung auslöst. Die App prüft deterministisch, in der Reihenfolge der Operationen:

1. Die Operation passt zum Schema der Operation (sonst „Format: …“). Eine fehlerhafte Operation wird einzeln abgelehnt und macht nicht die ganze Antwort ungültig. Ungültig ist eine Antwort nur, wenn `reply`, `proposal` oder die Liste `operations` selbst nicht zum Schema passen.
2. Der Wert passt zum Feld (bekannte Person, Tag Mo bis Fr, Dauer 1 bis 600 Minuten, Uhrzeit HH:MM, Titel nicht leer).
3. `said`: Die Nachrichtennummer gibt es (1 bis zur aktuellen Nachricht). Das Zitat hat mindestens 3 Zeichen und steht als Teilstring in genau dieser Nachricht. Groß- und Kleinschreibung, Leerraum und Anführungszeichen zählen nicht.
4. `inferred`: Begründung nicht leer, `based_on` nicht leer, jede genannte Kennung steht im Stand, und keine führt über ihre eigenen Grundlagen zurück zum Eintrag selbst (kein Schluss stützt sich auf sich selbst). Ein Schluss, der sich nur auf den Kalender stützt, wird also abgelehnt. Das war nach dem Technik-Test eine bewusste Entscheidung: Ohne Grundlage im Stand ließe sich ein Schluss nie automatisch entfernen. Der Prompt sagt deshalb auch, dass Nele nicht in den Stand muss.
5. **Löschregel:** Ein Eintrag mit Herkunft `said` wird nur entfernt oder mit anderem Wert überschrieben, wenn die Operation selbst `said` ist und eine spätere Nachricht nennt (Zitatprüfung wie oben). Ausnahme: Ein Eintrag, der in diesem Turn erst angelegt wurde, darf aus derselben Nachricht korrigiert werden („Kannst du Sofia noch dazunehmen? Ach nein, vergiss es“). Derselbe Wert noch einmal ändert einen `said`-Eintrag nicht. Ein `inferred`-Eintrag wird durch `said` mit gleichem Wert zur Vorgabe.
6. **Entfernt ist auch eine Vorgabe:** Entfernt eine `said`-Operation einen Eintrag, merkt sich die App das (für das Modell unsichtbar). Denselben Wert wieder aufnehmen geht nur mit `said` und einer Nachricht nach der Entfernung, als Schluss gar nicht. Sonst ließe sich „Lukas kann doch nicht“ mit dem alten Zitat aus Nachricht 1 umgehen.
7. **Abhängige Schlüsse:** Fällt ein Eintrag weg oder ändert sich sein Wert, entfernt die App alle Schlüsse, die sich darauf stützen, auch über mehrere Stufen. Fiele dabei die Grundlage der Operation selbst weg, wird sie abgelehnt.
8. Ungültige Operationen verwirft die App einzeln, die übrigen gelten. In der nächsten Runde steht im Prompt „Hinweise der App zu deiner letzten Antwort“ mit „abgelehnt: <Operation>, Grund: …“ und „automatisch entfernt: Schluss …“.

**Bekannte Lücke der Löschregel:** Die App prüft, dass das Zitat in einer späteren Nachricht steht, nicht, dass es zur Änderung passt. Ein Modell könnte den Donnerstag-Ausschluss mit dem Zitat „ohne die Externen“ aus Nachricht 3 entfernen, und die App würde das annehmen. Dasselbe gilt fürs Anlegen: „vormittags“ als Zitat für einen `said`-Ausschluss des Donnerstags würde angenommen, und als Grundlage eines Schlusses reicht jede vorhandene Kennung. Herkunft ist hier also nur formal belegt, nicht inhaltlich. Gezählt wird nachträglich, wie oft ein `said`-Tagesausschluss mit einem Zitat entfernt oder angelegt wurde, das den Tag nicht nennt (`unrelated_day_removals`, `unrelated_day_adds`).

*Prüfung in E* (`checkProposal`), nur gegen `said`-Einträge: Der Tag ist nicht ausgeschlossen. Gibt es Tage, die es sein sollen, ist es einer davon. Beginn nicht vor der frühesten Startzeit, Ende nicht nach der spätesten Endzeit, Dauer wie vorgegeben, Titel wie vorgegeben (Groß- und Kleinschreibung und Anführungszeichen zählen nicht). Tag und Titel gehen über die Aufzählung im Auftrag hinaus, sind aber genauso von Nele gesagte Vorgaben. Teilnehmende als Menge: Alle `said`-Teilnehmenden sind dabei, und niemand ist dabei, der nicht im Stand steht (Nele zählt immer als im Stand). Die Fehlermeldung nennt den Verstoß und das Zitat, zum Beispiel „Donnerstag ist ausgeschlossen (Nachricht 2: „Donnerstag geht nicht“)“. Der zweite Versuch bekommt denselben Prompt mit dem Stand nach den Operationen des ersten Versuchs, den Hinweisen dazu und die Fehlermeldung. Seine Operationen nimmt die App nicht an (das steht in der Fehlermeldung), geprüft wird gegen den Stand nach dem ersten Versuch. Sonst könnte das Modell die Vorgabe im zweiten Versuch selbst entfernen, etwa über die Ausnahme für Einträge aus demselben Turn. Ein zweiter Versuch mit `proposal: null` oder ungültiger Ausgabe zählt wie ein ungültiger Vorschlag: Die Karte wird zurückgezogen.

*Festgelegt vor dem Lauf:*

- Macht das Modell von sich aus `proposal: null`, bleibt die alte Karte stehen, wie in A–C. E prüft nur neue Vorschläge, keine stehengebliebene Karte.
- Eine ungültige Ausgabe (Schema) ändert weder Stand noch Karte, wie in A–C.
- Der Grader ist unverändert. Für „Entwurf stimmt“ wird der Stand in die Form des v1-Entwurfs übertragen, mit `said`- und `inferred`-Einträgen: Das ist, was die App für den Termin hält. Nele kommt dabei zu den Teilnehmenden dazu, weil sie laut Prompt nicht im Stand stehen muss. Nach einer ungültigen Ausgabe gibt es wie in A–C keinen Entwurf für diesen Turn. Der Vergleich mit den Entwurfszahlen aus A–C ist nur ungefähr, weil dort das Modell den Entwurf schrieb.

*Prompt.* Rolle, Planungsrahmen, Personen, Kalender und Regeln sind byte-gleich mit v1 (Test `prompt: everything before the output section is byte-identical to v1`). Anders ist nur der Abschnitt ab „Ausgabe als JSON:“: `reply` und `proposal` wie bisher, statt `draft` das Feld `operations` mit Erklärung der Felder und den vier Regeln der App (wörtlich in `prompts/v1/system-state.txt`). Der Nutzerteil ist der von A mit drei Unterschieden: Neles Nachrichten sind nummeriert („Nele [3]: …“, auch die neue Nachricht), dazu der Stand als JSON und, wenn es welche gibt, die Hinweise der App. D und E haben denselben Prompt, E bekommt nur im Fall einer Zurückweisung die Fehlermeldung angehängt. Das Ausgabeschema (`STATE_OUTPUT_SCHEMA`) ist flach: eine Art Operation mit Feldern, die `null` sein dürfen.

*Zählregel.* Abgebrochene Läufe und Läufe mit mindestens einer ungültigen Ausgabe zählen als nicht bestanden, auch wenn sich der Lauf danach erholt (strenger als im Hauptlauf, wo nur der letzte Turn zählte; dort gab es keine ungültigen Ausgaben). Ein Format, das ein Modell nicht bedienen kann, ist ein Ergebnis über das Muster. Daneben steht die Zahl ohne diese Läufe (Regel des Zusatzlaufs small). Ungültige Ausgaben werden pro Versuch gezählt, auch im zweiten Versuch von E. Rückfälle zählt der Grader nur an der Karte. Ein Vorschlag, den E zurückweist, erscheint deshalb nicht als Rückfall. Gezählt wird er getrennt als zurückgewiesener Vorschlag, auch wie viele davon auf einem ausgeschlossenen Tag lagen. Die Modellaufrufe im Plan des Runners zählen nur Turns, die zweiten Versuche in E kommen dazu.

*Zusätzliche Kennzahlen:* übernommene und abgelehnte Operationen, abgelehnte nach Grund (Zitat steht nicht in der Nachricht, geschützte Vorgabe, Schluss ohne Grundlage, sonstige), automatisch entfernte Schlüsse, Tagesausschlüsse mit fremdem Zitat entfernt, in E zurückgewiesene Vorschläge und ob der zweite Versuch gültig war.

*Modelle und Läufe.* `claude-haiku-5-5` über `claude -p` wie im Hauptlauf, `eu.mistral-large-4` und `eu.glm-53-flash` über das Gateway wie im Zusatzlauf small (Gateway-Modelle und Haiku in getrennten Prozessen, damit die Gateway-Umgebung Haiku nicht erreicht). Effort `low`. Bedingungen D und E, alle vier Szenarien, 20 Wiederholungen, keine Einzelnachricht. Set `provenance` in `params.json`, Daten in `data/raw/provenance/`, Kennzahlen in `data/results/summary-provenance.json`. Erst ein Technik-Test mit einem Gespräch pro Modell und Bedingung, dann Kostenschätzung, dann der Lauf. Budget fürs Gateway höchstens 15 $, geschätzt aus Tokens mal Listenpreis. Wird es knapp, weniger Wiederholungen (mindestens 10), dokumentiert.

*Vergleich.* D und E sind ganze Verfahren: App-geführter Stand, Herkunft, Regeln, anderes Ausgabeformat und Rückmeldungen ändern sich zusammen, E bekommt zusätzlich einen zweiten Aufruf. Ein Unterschied lässt sich deshalb nicht allein der Herkunft zuschreiben. D und E gegen A, B und C desselben Modells aus den vorhandenen Daten (Haiku aus main, Mistral und GLM aus small), gepoolt über die vier Szenarien. Beschreibend, mit Wilson-Intervallen, Unterschiede innerhalb der Intervalle sind kein Befund. Die A–C-Zahlen entstanden mit anderem Prompt-Ende und anderem Gedächtnis, und bei Mistral und GLM nach der Zählregel von small. Im Hauptlauf und bei Mistral und GLM in A–C gab es keine unbrauchbaren Läufe, die Zählregeln geben dort also dieselben Zahlen.

*Erwartungen, offen formuliert:*

1. **Haiku:** D und E liegen nahe an A (80/80). Viel Luft nach oben gibt es nicht. Das komplexere Format kann aber Läufe kosten, durch ungültige Ausgaben oder einen Stand, der sich festfährt. D unter A ist möglich.
2. **Mistral und GLM, D:** Der Donnerstag-Ausschluss bleibt im Stand, weil ihn das Modell nicht ohne spätere Nachricht entfernen kann. Ob das die Rückfälle auf Donnerstag senkt, ist offen. Mistral schlug in A schon Donnerstag vor, während „Donnerstag geht nicht“ im Verlauf stand. Ein Stand ist nur eine weitere Darstellung desselben Wunsches, und der Vorschlag kommt weiter vom Modell. **„D bringt nichts“ gegenüber A ist ein mögliches Ergebnis.**
3. **E:** Mindestens so gut wie D, soweit der Stand stimmt, weil E Vorschläge auf ausgeschlossenen Tagen abfängt und die Modelle im zweiten Versuch meist einen gültigen Vorschlag liefern dürften. E kann aber unter D liegen, wenn der Stand falsch ist (eine falsche Vorgabe lässt richtige Vorschläge scheitern) oder wenn der zweite Versuch auch scheitert.
4. **Neue Fehlerarten** sind wahrscheinlich: erfundene oder ungenaue Zitate (abgelehnt), Schlüsse ohne Grundlage, Vorgaben, die mit einem unpassenden Zitat aus einer späteren Nachricht entfernt werden (Lücke oben), und Modelle, die gegen dieselbe Ablehnung immer wieder anlaufen.
5. Haikus Fehler aus B („vormittags“ wird zu „Donnerstag ausgeschlossen“) kommt als Schluss mit Grundlage `latest_end` in den Stand und fällt mit „Vormittags geht doch nicht“ automatisch weg. Speichert Haiku ihn als `said`, greift das nicht. Wie oft das passiert, ist offen.

*Nach dem Start des Laufs D/E* (nichts davon ändert Prompt, Regeln oder Grader, der eingefrorene Stand `23bd66e0aa007a83` gilt für alle Läufe): Der Technik-Test nach dem Tag war Wiederholung 1 des Laufs (je Modell, Szenario und Bedingung ein Gespräch) und zählt mit. Danach wurde der Gateway-Runner mit höherer Parallelität neu gestartet (`concurrency.claude-gateway` 12 statt 6 in `params.json`). Unterbrochene Gespräche hinterließen keine Datei und liefen von vorn. Gelaufen sind alle 20 Wiederholungen, geschätzte Gateway-Kosten 6,36 $. Abweichung zwischen Spec und Code, ohne Einfluss auf das Ergebnis: Bei Einzelwerten ist die Kennung der Feldname. Nach einer `said`-Entfernung ist deshalb nicht nur derselbe, sondern jeder neue Wert ohne spätere Nachricht gesperrt (Mistral, `golive-long` E r4: `set latest_end 17:00` als Schluss abgelehnt, der Lauf hat bestanden).
