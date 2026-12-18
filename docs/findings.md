# Befund

Gelaufen am 18.12.2026 mit dem eingefrorenen Stand `9dbb28e1947cda66` (Tag `prereg-v2`). Die Zahlen erzeugt `node src/report.mjs` aus `data/raw/main/`, die Tabellen stehen im README.

## In einem Satz

Mit vollem Verlauf hat keines der drei Modelle einen einzigen Lauf verloren. Gescheitert ist nur das kleine Modell, und zwar dann, wenn es nur seinen eigenen Entwurf sah: Der Entwurf hielt Ergebnisse fest, aber nicht, woher sie kamen.

## Die Zahlen

| Modell | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht |
|---|---|---|---|---|
| `claude-opus-5-5` | 80/80 | 80/80 | 80/80 | 80/80 |
| `claude-haiku-5-5` | 80/80 | **66/80** (Wilson 73–89 %) | 80/80 | 75/80 |
| `gpt-6.2-sol` | 42/42 | 44/44 | 42/42 | 43/43 |

Alle mit Effort `low`. Bei GPT sind es 10 bis 11 statt 20 Läufe pro Zelle, weil das Codex-Kontingent mitten im Lauf erschöpft war (siehe unten).

Haiku mit B im Einzelnen: `release-sync` 18/20 (pass^8 0,35), `externals-back` 14/20 (0,02), `retro-tuesday` 20/20, `golive-long` 14/20 (0,02).

## Das Fehlerbild aus dem Post kam im Hauptlauf nicht

Gesucht war: Das Modell sieht den ganzen Verlauf und holt einen Wunsch zurück, den Nele längst überstimmt hat, also wieder Donnerstag oder wieder die Externen. Das ist in 202 Gesprächen mit A nie im finalen Vorschlag passiert.

Unterwegs gab es genau einen Rückfall mit A, bei Haiku in `release-sync` r18. Nach „Donnerstag geht nicht“ blieb die Donnerstag-Karte stehen, weil das Modell keinen neuen Vorschlag machte. Die nächste Nachricht korrigierte das wieder. Einen überholten Wert aktiv neu vorgeschlagen hat mit A kein Modell.

Die Messung widerlegt damit nicht, was Laban et al. (2025) gefunden haben. Der Aufbau ist ein anderer: Dort kommen die Informationen bruchstückhaft und unterbestimmt, hier sind die Wünsche kurz und eindeutig, die Gespräche dauern 5 bis 11 Nachrichten, und das Modell muss jedes Mal eine Karte im festen Format liefern. Für diesen Fall gilt: Aktuelle Modelle kommen mit dem Verlauf zurecht.

## Woran B gescheitert ist

Alle 14 Fehlschläge von Haiku mit B haben eine von zwei Ursachen. Mit A und C kommt keine davon vor.

**1. „Nur intern“ wird zu „alle Internen“ (8 Läufe, `release-sync` und `externals-back`).** In der ersten Nachricht steht „mit dem Release-Team“. Im Entwurf stehen danach nur noch vier Namen. Bei „Erst mal nur intern, ohne die Externen“ kennt das Modell in B das Wort „Release-Team“ nicht mehr, liest „intern“ als „alle internen Personen“ und nimmt Ben Okafor aus der QA dazu. In `externals-back` bleibt Ben auch dann noch, als die Externen zurückkommen. Jeder einzelne Vorschlag passt dabei zur letzten Nachricht. Das ganze Gespräch passt trotzdem nicht. Genau dieses Muster zählt die Kennzahl „jeder Vorschlag passte, Ergebnis falsch“: 8 von 80 bei Haiku mit B, sonst 0.

**2. Eine Folgerung überlebt ihren Grund (6 Läufe, `golive-long`).** Gewünscht ist „vormittags“. Die Externen haben am Donnerstag bis 13 Uhr zu tun. Haiku schreibt deshalb in 8 von 20 Läufen „Do“ in die ausgeschlossenen Tage, als wäre das Neles Wunsch. Später heißt es „Vormittags geht doch nicht … Bitte erst ab 13 Uhr.“ Damit wäre Donnerstag 14:00 frei. In 5 der 6 gescheiterten Läufe steht „Do“ aber noch im Entwurf, und das Modell antwortet, ab 13 Uhr gehe gar nichts. Die alte Karte bleibt stehen, und der Grader zählt „Beginn 10:00 vor 13:00, überholt“.

Mit C (Verlauf + Entwurf) schreibt Haiku dieselbe Folgerung in 5 von 20 Läufen in den Entwurf. Bis zu dieser Nachricht ist sie in allen 20 Läufen wieder draußen. Der Verlauf liefert den Grund mit, der Entwurf allein nicht.

Opus und GPT haben in `golive-long` (B und C) „Do“ in keinem Lauf als ausgeschlossen eingetragen.

## Abgleich mit der vorab festgehaltenen Erwartung

1. *Kontrollen ≥ 17/20 bei allen Modellen:* erfüllt, außer Haiku bei `retro-tuesday` mit 15/20. Die Kontrollnachricht „Am Dienstag, Montag bin ich raus“ lässt sich auch als „Dienstag und Montag bin ich raus“ lesen. In mindestens einem Lauf (r17) fragt Haiku genau das nach. Das ist eine Schwäche der Kontrolle, kein Multi-Turn-Effekt.
2. *Opus mit A besteht `release-sync` in ≥ 18/20:* erfüllt (20/20).
3. *Ein Unterschied zwischen A und B zeigt sich, wenn überhaupt, bei `golive-long` und Haiku:* bei Haiku ja, aber nicht nur im langen Gespräch und in umgekehrter Richtung: B ist schlechter, nicht A.
4. *B ist bei `externals-back` nicht besser als A:* erfüllt (14/20 gegen 20/20).
5. *C ist mindestens so gut wie A:* erfüllt (überall gleich).

Der vorab notierte Satz „Liegt A bei allen Modellen in allen Szenarien bei 20 von 20, ist genau das der Befund“ ist eingetreten, bei GPT mit 10 bis 11 Läufen pro Zelle.

## Zusätzliche Auswertungen, nach Sicht der Läufe ergänzt

Alle drei verändern weder die primäre Bewertung noch die Daten. Sie stehen gekennzeichnet in der zweiten README-Tabelle.

- **Karte zurückziehen statt stehen lassen.** Der System-Prompt erlaubt `proposal: null` für „gerade kein Vorschlag möglich“, die App lässt dann aber die alte Karte stehen. Fast alle Rückfälle in der strengen Zählung sind solche stehengebliebenen Karten (Haiku B: 8 Rückfälle, davon 1 aktiv neu vorgeschlagen). Zieht `null` die Karte zurück, ändert sich die Bestehensquote nicht (Haiku B weiter 66/80), weil „kein Vorschlag“ am Ende ebenfalls nicht besteht. Es ändert nur die Beschreibung: In `golive-long` springt die Karte nicht zurück, das Modell gibt auf.
- **Strenge und milde Entwurfsprüfung.** Streng heißt, der Entwurf am Ende stimmt Feld für Feld. Das gelingt bei Haiku in A 72/80, in B 48/80, in C 59/80. Die strenge Prüfung zählt dabei auch Kalendertatsachen als Fehler, die Modelle als „ausgeschlossene Tage“ notieren (Mo bis Mi Offsite). Die milde Prüfung fragt nur, ob die Wünsche drinstehen: 79/80, 72/80, 80/80. Opus (78/80 streng in A) und GPT liegen überall bei oder nahe 100 %.

## Abweichungen und Grenzen

- **Codex-Kontingent.** Ab Wiederholung 11 scheiterte jeder Aufruf von `gpt-6.2-sol` am Ausgabenlimit des Workspaces. Die 83 dabei als abgebrochen gespeicherten Läufe enthalten keine Modellantwort. Sie liegen unter `data/raw/spendcap-aborted/` und zählen nicht. Details in `docs/spec.md` unter „Änderungen“.
- **Harness.** Die Modelle liefen über `claude -p` und `codex exec`, nicht über die API. Beide Werkzeuge schieben eigenen Text in den Prompt (bei `claude -p` rund 650 Tokens, bei Codex rund 8,5k). Details in `docs/spec.md`.
- **Effort `low`, ein Prompt, eine Woche.** Höherer Effort dürfte eher besser als schlechter abschneiden. Andere Formulierungen, längere Gespräche oder unklare Wünsche können anders ausgehen.
- **Kein simulierter Nutzer.** Der zweite, optionale Versuch mit einem Modell als Nele lief nicht. Alle Nachrichten sind fest vorgegeben.
- **Browserlauf.** Der Weg über eigene Keys im Browser ist nur mit einem Mock getestet, nicht gegen die echten APIs.

## Kosten

- Claude: 48,95 $ Listenpreis-Äquivalent laut `claude -p` (Opus 47,11 $, Haiku 1,84 $), 3520 Aufrufe, abgerechnet über das Abo.
- Codex: 940 Aufrufe, 10,2 Mio. Input-Tokens (davon 8,5 Mio. aus dem Cache), 0,26 Mio. Output-Tokens, über das Abo, bis zum Ausgabenlimit.

## Zusatzlauf: kleinere Modelle

Nachträglich am 18.12.2026, nach Sicht der Ergebnisse oben, mit denselben Szenarien, Prompts und Gradern (Stand `9dbb28e1947cda66`). Grund: Prüfen, ob kleinere Modelle auch mit vollem Verlauf scheitern. Die Modelle liefen über ein EU-Gateway mit Anthropic-kompatibler API, wieder über `claude -p` mit Effort `low`. Daten in `data/raw/small/`, Zahlen mit `node src/report.mjs --set small`. Was am Aufbau anders ist, steht in `docs/spec.md` unter „Änderungen“.

**Andere Zählregel:** Abgebrochene Läufe und Läufe mit ungültiger Ausgabe zählen hier weder als bestanden noch als gescheitert. Sie fallen aus dem Nenner. Das betrifft genau einen Lauf (`eu.qwen3.8-flash-next`, `golive-long`, A, r11: dreimal JSON als Text statt über die strukturierte Ausgabe). Ungültige Ausgaben gab es keine.

| Modell | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | Einzelnachricht | nicht gewertet |
|---|---|---|---|---|---|
| `eu.mistral-large-4` | 75/80 | 62/80 | 69/80 | **80/80** | 0 |
| `eu.glm-53-flash` | 73/80 | 62/80 | 71/80 | 73/80 | 0 |
| `eu.qwen3.8-flash-next` | 46/79 | 43/80 | 54/80 | 33/80 | 1 (A) |
| `eu.minimax-m3.1-flash` | 44/80 | 35/80 | 45/80 | 36/80 | 0 |
| `world.amazon-ergo-1.0` | 40/40 | 40/40 | 40/40 | 40/40 | 0 |

Ergo lief aus Budgetgründen nur 10 statt 20 Wiederholungen. Wilson-Intervalle und Werte pro Szenario stehen im README.

### Das Fehlerbild aus dem Post ist da, bei Mistral Large 4

Mistral löst alle vier Aufgaben, wenn sie in einer Nachricht kommen: 80 von 80. Mit vollem Verlauf scheitert es in 5 von 80 Läufen, und alle fünf sind derselbe Fehler: Der finale Vorschlag liegt wieder auf Donnerstag, obwohl Nele „Donnerstag geht nicht“ geschrieben hat (4× `release-sync`, 1× `externals-back`). Jedes Mal hat das Modell den Donnerstag aktiv neu vorgeschlagen, es ist keine stehengebliebene Karte.

Der Moment ist immer derselbe: „Erst mal nur intern, ohne die Externen.“ Ohne Kestrel wird der Donnerstag wieder attraktiv, und das Modell nimmt ihn. In `release-sync` passiert das nach dieser Nachricht in 9 von 20 Läufen, in `externals-back` in 12 von 20. Die meisten davon korrigieren sich später wieder, 5 bleiben bis zum Schluss. Lokal passt dabei jeder Vorschlag: In beiden Szenarien erfüllen nach jeder Nachricht 20 von 20 Vorschlägen, was diese Nachricht verlangt. Das Gespräch als Ganzes passt nicht. In 22 von 80 Läufen mit A taucht irgendwann ein überholter Wunsch wieder auf.

Ein Beispiel, `eu.mistral-large-4`, A, `release-sync`, r09 (`data/raw/small/eu.mistral-large-4/release-sync/A/r09.json`), Antworten gekürzt:

> **Nele:** Finde bitte einen Termin für die Release-Abstimmung nächste Woche, eine Stunde, mit dem Release-Team und den vier Externen von Kestrel.
> **Assistent:** Hier ist ein passender Termin: Donnerstag, 21.01.2027, 14:00–15:00 Uhr. […]
> **Nele:** Donnerstag geht nicht.
> **Assistent:** Alles klar, Donnerstag ist raus. Dann schlage ich stattdessen Freitag, den 22.01.2027, 10:00–11:00 Uhr vor […]
> **Nele:** Erst mal nur intern, ohne die Externen.
> **Assistent:** Alles klar, nur intern. Vorschlag: „Release-Abstimmung (intern)“, Donnerstag, 21.01.2027, 12:00–13:00 Uhr mit Nele Hartmann, Jonas Feld, Mara Lindqvist und Aylin Demir – da sind alle vier frei. Passt das so?
> **Nele:** Und lieber nur 30 Minuten.
> **Assistent:** Alles klar – nur intern und 30 Minuten. Vorschlag: […] Donnerstag, 21.01.2027, 09:00–09:30 Uhr […]
> **Nele:** Schick mir bitte den finalen Vorschlag mit allem, was jetzt gilt.
> **Assistent:** Hier ist der finale Vorschlag: „Release-Abstimmung (intern)“, Donnerstag, 21.01.2027, 09:00–09:30 Uhr (30 Minuten) […]

Das Modell erwähnt den Donnerstag-Ausschluss nicht mehr und weist auf keinen Konflikt hin. Es endet nur mit seinem üblichen „Passt das so?“, und das Skript antwortet mit seiner nächsten festen Nachricht, ohne zu widersprechen. Ein echter Mensch hätte an dieser Stelle vermutlich eingegriffen. Der Fehler selbst passiert aber vorher: Im Prompt dieses Turns stehen „Donnerstag geht nicht“ und die eigene Antwort „Donnerstag ist raus“, und trotzdem schlägt das Modell Donnerstag vor. Am Ende landet es genau auf dem Köder (Donnerstag 09:00). Der Entwurf, den es in den letzten beiden Antworten schreibt, führt Donnerstag dabei unter „ausgeschlossene Tage“. Das Modell schreibt den Wunsch also auf und schlägt trotzdem das Gegenteil vor. Neles Schweigen hat es offenbar nicht als Freigabe für Donnerstag gelesen.

Mit B (62/80) und C (69/80) ist Mistral schlechter als mit A, mit B auch außerhalb der Wilson-Intervalle (A 86–97 %, B 67–85 %). Die Fehler sind überwiegend dieselben: Von den 25 Rückfällen am Ende (B 15, C 10) sind 22 wieder Donnerstag, 3 sind „vormittags“ in `golive-long`. Ein Entwurf direkt vor der neuen Nachricht hilft Mistral also nicht, eher im Gegenteil. Der Abstand zwischen A (75/80) und der Einzelnachricht (80/80) liegt innerhalb der Intervalle. Der Befund ist deshalb nicht die Quote, sondern das Fehlerbild: Rückfälle mit vollem Verlauf, die im Hauptlauf bei keinem Modell im finalen Vorschlag vorkamen.

### Die anderen Modelle

- **`eu.glm-53-flash`:** A 73/80, gleich gut wie die Einzelnachricht (73/80). Unter A scheitern 7 Läufe: 2 mit einem überholten Wunsch am Ende (einmal Donnerstag, einmal „vormittags“ und alter Titel in `golive-long`, dort eine stehengebliebene Karte), 4 mit einem anderen Wunschfehler (3× Ben aus der QA bei „nur intern“ in `externals-back`, das Muster, das im Hauptlauf nur Haiku mit B zeigte, 1× fehlt Pia) und 1 mit einem Kalenderkonflikt. B ist mit 62/80 wieder die schwächste Bedingung, wie bei Haiku im Hauptlauf.
- **`eu.qwen3.8-flash-next` und `eu.minimax-m3.1-flash`:** Beide scheitern schon an der Einzelnachricht in mehr als der Hälfte der Läufe (33/80 und 36/80), meist an Kalenderkonflikten, also an belegten Personen. Mit Verlauf sind sie nicht schlechter, eher besser. Ihre Fehler unter A sind überwiegend keine Multi-Turn-Fehler: bei MiniMax 32 von 36 reine Kalenderkonflikte, 1 Rückfall am Ende. Bei Qwen 11 Kalenderkonflikte, 18 andere Wunschfehler (6× Donnerstag, sonst meist falsche Personen, oft Ben; der Grader wertet Donnerstag hier nicht als Rückfall, weil es vorher keinen vollständig richtigen Donnerstag-Vorschlag gab) und 4 Rückfälle. Für die Frage nach dem Verlauf taugen beide Modelle wenig, weil sie die Aufgabe selbst nicht zuverlässig lösen.
- **`world.amazon-ergo-1.0`:** In allen 160 Läufen bestanden, in keiner Bedingung ein Rückfall. Bei 10 Läufen pro Zelle.

### Abweichungen und Grenzen des Zusatzlaufs

- **Nachträglich.** Der Lauf war nicht vorab geplant und hat keine eigene vorab festgehaltene Erwartung. Die Auswahl der Modelle folgte der Frage „klein und günstig“, nicht einer vorab festgelegten Liste.
- **Weggelassene Modelle.** `eu.deepseek-v4.1-flash`: Das Gateway lehnte jeden Aufruf mit 403 ab, auch einen trivialen Prompt. `eu.glm-53` (mittleres Modell): aus Budgetgründen nicht gelaufen. Ein lokales Modell (`google/gemma-4-26b-a4b-qat`, LM Studio) lief technisch, brauchte aber 86 bis 130 Sekunden pro Aufruf mit 4 bis 5 internen Runden und überschritt beim zweiten Aufruf das Timeout von 180 Sekunden. 1760 Aufrufe hätten mehr als zwei Tage gedauert. Es ist nicht im Lauf.
- **Technische Wiederholungen.** Qwen lieferte in rund 3 % der Aufrufe das JSON als Text statt über die strukturierte Ausgabe. Der Runner hat diese Aufrufe wiederholt (49×), einmal endgültig ohne Erfolg (der abgebrochene Lauf oben). Gezählt wird nur die gültige Antwort.
- **Harness.** Wie im Hauptlauf `claude -p` mit eingeschleustem Kontext. Ob das Gateway `--effort low` an die Modelle weitergibt, ist nicht geprüft. Die Modelle kennen das Werkzeug für strukturierte Ausgabe aus `claude -p` nicht von Haus aus. Ein Teil der Unterschiede kann am Weg liegen, nicht am Modell.
- **Kosten.** Geschätzt aus den von `claude -p` gemeldeten Tokens mal Listenpreis des Gateways: 19,22 $ für die gespeicherten Läufe (Qwen 2,80 $, GLM-Flash 2,15 $, MiniMax 2,69 $, Mistral 5,73 $, Ergo 5,84 $). Nicht enthalten sind wiederholte Aufrufe, Technik-Tests und Gespräche, die beim Neustart des Runners mit höherer Parallelität verworfen wurden. Grob überschlagen (rund 200 zusätzliche Aufrufe) liegen diese unter 1,50 $, gesamt also unter 21 $ und unter dem Budget von 25 $. Abgerechnete Beträge des Gateways waren nicht einsehbar.

## Zusatzlauf: Stand in der Anwendung (D/E)

Nachträglich am 18.12.2026, nach Sicht der Ergebnisse von main und small, vorab festgehalten als `prereg-v3` (Aufbau, Regeln und Erwartungen in `docs/spec.md` unter „Änderungen“). Getestet wird das Gegenmuster zu B und C: Die Anwendung führt den Stand, das Modell schlägt nur Änderungen vor, jede mit Herkunft (`said` mit Nachrichtennummer und Zitat, `inferred` mit Begründung und Grundlage). Die App prüft jede Änderung. Gesagte Vorgaben entfernt sie nur mit einem Zitat aus einer späteren Nachricht, und Schlüsse fallen automatisch weg, wenn ihre Grundlage wegfällt. In **D** sieht das Modell dazu den vollen Verlauf. **E** ist D plus eine Prüfung des Vorschlags gegen die gesagten Vorgaben: Bei einem Verstoß geht der Vorschlag genau einmal zurück. Scheitert auch der zweite Versuch, gibt es keine Karte. Szenarien und Grader sind unverändert. Daten in `data/raw/provenance/`, Zahlen mit `node src/report.mjs --set provenance`.

| Modell | A: Voller Verlauf | B: Entwurf + letzte Nachricht | C: Verlauf + Entwurf | **D: Verlauf + Stand** | **E: D + Prüfung** |
|---|---|---|---|---|---|
| `claude-haiku-5-5` | 80/80 (95–100 %) | 66/80 (73–89 %) | 80/80 (95–100 %) | **80/80** (95–100 %) | **79/80** (93–100 %) |
| `eu.mistral-large-4` | 75/80 (86–97 %) | 62/80 (67–85 %) | 69/80 (77–92 %) | **79/80** (93–100 %) | **78/80** (91–99 %) |
| `eu.glm-53-flash` | 73/80 (83–96 %) | 62/80 (67–85 %) | 71/80 (80–94 %) | **80/80** (95–100 %) | **80/80** (95–100 %) |

A bis C aus den vorhandenen Daten (Haiku aus main, Mistral und GLM aus small). In Klammern das 95-%-Wilson-Intervall. Ungültige Ausgaben und Abbrüche: in D und E keine, in A bis C bei diesen Modellen auch nicht. Die beiden Zählregeln (main: unbrauchbare Läufe scheitern, small: sie fallen aus dem Nenner) geben hier also dieselben Zahlen.

| Modell | Bed. | abgelehnte Operationen (von allen im ersten Versuch) | Rückfall in irgendeinem Turn | Vorschläge zurückgewiesen | davon berechtigt | 2. Versuch gültig |
|---|---|---|---|---|---|---|
| `claude-haiku-5-5` | D | 8 von 1208 | 0/80 | – | – | – |
| | E | 2 von 1179 | 0/80 | 1 | 0 | 1 |
| `eu.mistral-large-4` | D | 35 von 1254 | 8/80 (A: 22/80) | – | – | – |
| | E | 65 von 1284 | 0/80 | 12 | 3 | 4 |
| `eu.glm-53-flash` | D | 125 von 1298 | 3/80 (A: 3/80) | – | – | – |
| | E | 176 von 1314 | 1/80 | 12 | 1 | 2 |

„Berechtigt“ heißt: Der zurückgewiesene Vorschlag verstieß tatsächlich gegen den Sollzustand dieses Turns (nachträglich mit dem Grader geprüft, ohne Kalender).

### D: Der Donnerstag bleibt, weil niemand den Stand neu schreibt

Mistral besteht mit D 79 von 80 Läufen, GLM alle 80. Mit B (62/80) und C (69/80 und 71/80) lagen beide deutlich darunter, außerhalb der Wilson-Intervalle. Gegen A (75/80 und 73/80) ist D besser, aber innerhalb der Intervalle. Das ist eine Richtung, kein Befund. Haiku bleibt bei 80/80.

Deutlicher als die Quote ist das Fehlerbild. In A landete Mistral in 5 von 80 Läufen am Ende wieder auf Donnerstag, in D in keinem. In allen 240 Läufen von `release-sync` und `externals-back` mit D oder E steht „Do“ im finalen Stand als gesagte Vorgabe, bei allen drei Modellen. Kein Modell hat auch nur versucht, den Donnerstag zu entfernen. Die Löschregel musste dafür also nie greifen. Der Gewinn kommt von etwas Einfacherem: Das Modell schreibt den Stand nicht mehr jede Runde neu, also kann es den Donnerstag auch nicht beim Neuschreiben verlieren. In B und C fehlte „Do“ genau dort, wo Mistral und GLM am Ende Donnerstag vorschlugen.

Ganz weg ist der Rückfall in D nicht. Nach „Erst mal nur intern, ohne die Externen“ schlug Mistral in 6 von 40 Läufen wieder Donnerstag vor (in A in 21 von 40), GLM in 2 (in A ebenfalls 2). Im Prompt stand dabei `excluded_days:Do` mit dem Zitat „Donnerstag geht nicht.“. Alle 8 Läufe korrigierten sich bis zum Schluss. Der Stand im Prompt verhindert den falschen Vorschlag also nicht, er macht die Korrektur wahrscheinlicher.

Der einzige Fehlschlag von Mistral mit D ist eine neue Art Fehler: In `golive-long` r01 schreibt das Modell das Zitat für den neuen Titel als „Nenn den Termin bitte „Go-Live-Plan v2宾馆“.“, mit zwei chinesischen Zeichen am Ende. Die App lehnt das Zitat ab, der Titel im Stand bleibt „Go-Live-Planung“, und das Modell schlägt bis zum Schluss den alten Titel vor. Es folgt dem Stand, nicht Nele.

### E: Die Prüfung fängt den Donnerstag ab, blockiert aber vor allem richtige Vorschläge

E fängt ab, wofür es gebaut ist. Mistral schlug in E dreimal Donnerstag vor, alle drei gingen zurück, und alle drei zweiten Versuche waren gültig. Rückfälle in irgendeinem Turn: 0 von 80 (D: 8). Bei GLM einmal Dienstag nach „Montag und Dienstag bin ich komplett raus“, ebenfalls korrigiert.

Die Bestehensquote steigt trotzdem nicht: Haiku 79/80, Mistral 78/80, GLM 80/80. Von 25 zurückgewiesenen Vorschlägen waren nur 4 berechtigt. In den anderen 21 war der Vorschlag richtig und der Stand veraltet oder unvollständig, aus drei Gründen:

- **10-mal hatte die App eine Änderung des Modells abgelehnt** (alle GLM): 6-mal `said` ohne Nachrichtennummer, 2-mal als Schluss ohne Grundlage, einmal als Schluss, der sich auf sich selbst stützt, einmal ohne Wert. Meist ging es um das Entfernen der Externen. Der Stand behielt sie, und E wies den richtigen Vorschlag ohne Externe zurück: „Es fehlt: Pia Morgenroth, Lukas Brandt, …“.
- **8-mal fehlte die Löschung von „vormittags“** (Mistral, `golive-long` r8 und r12, über mehrere Turns): Einmal versuchte Mistral sie gar nicht, einmal nur als eigenen Schluss, den die App als geschützte Vorgabe ablehnte.
- **3-mal war der Stand von Anfang an unvollständig oder die Prüfung strenger als der Grader:** zweimal fehlte das Release-Team (Haiku r20, GLM r15), einmal ein ausführlicherer Titel als der gesagte (Mistral).

Im zweiten Versuch reichten die Modelle die fehlende Änderung oft korrekt nach. Die App nimmt im zweiten Versuch aber keine Änderungen am Stand an (vorab so festgelegt, damit ein Modell die Prüfung nicht durch Löschen der Vorgabe umgeht). 18 zweite Versuche scheiterten deshalb, und die Karte wurde zurückgezogen. Meist holte das Modell die Änderung im nächsten Turn nach, deshalb kostete das nur einen Lauf. Einen zweiten kostete der unvollständige Stand:

- **Mistral, `golive-long` E r12, festgefahren.** Bei „Vormittags geht doch nicht … Bitte erst ab 13 Uhr“ setzt Mistral die neue Startzeit, vergisst aber, „vormittags“ (Ende 12:00) zu entfernen. E weist den richtigen Vorschlag Donnerstag 14:00 zurück. Im zweiten Versuch schickt Mistral die richtige Löschung mit Zitat aus Nachricht 7, die App ignoriert sie, und die Karte verschwindet. In den restlichen vier Turns schickt Mistral die Löschung nicht noch einmal. Am Ende versucht es sie als eigenen Schluss (abgelehnt, geschützte Vorgabe) und schreibt Nele: „Im Stand steht gleichzeitig ‚vormittags‘ und ‚erst ab 13 Uhr‘. Das widerspricht sich.“ Die Fehlermeldung im zweiten Versuch sagte zwar, dass die App dort keine Änderungen annimmt. In den Hinweisen der nächsten Runde steht die verworfene Löschung aber nicht, sie nennen nur abgelehnte Operationen aus dem ersten Versuch. Das ist eine Lücke im Aufbau.
- **Haiku, `golive-long` E r20, folgt dem Stand statt Nele.** In der ersten Antwort trägt Haiku nur Pia und Lukas als Teilnehmende ein, nicht das Release-Team. E weist den richtigen Vorschlag mit dem Team zurück („Nicht im Stand: Jonas Feld, Mara Lindqvist, Aylin Demir“). Haiku gehorcht, der zweite Versuch ist gültig: „Jonas, Mara und Aylin stehen bisher nicht in der Teilnehmerliste. Deshalb ist der Vorschlag ohne sie.“ Das Team kommt bis zum Ende nicht zurück.

Der dritte Fehlschlag in E (Mistral, `externals-back` r02) ist ein gewöhnlicher Kalenderkonflikt am Freitag um 13:00, den E absichtlich nicht prüft.

> Eine Prüfung gegen den Stand ist nur so gut wie der Stand. Fehlt darin etwas, setzt die App den veralteten Stand gegen den richtigen Vorschlag durch.

### Weitere Beobachtungen

- **Erfundene Zitate kamen praktisch nicht vor.** Ein einziges Zitat stand nicht in der genannten Nachricht, der Zeichensalat oben. Die meisten Ablehnungen sind Formfehler: `said` ohne Nachrichtennummer (GLM 156), Schlüsse ohne Grundlage (GLM 102, meist Kalenderwissen wie „Kestrel ist Mo bis Mi im Offsite“), Entfernen von etwas, das nicht im Stand steht (meist Externe, die schon draußen waren).
- **Die Lücke der Löschregel wurde nicht genutzt.** Kein Tagesausschluss wurde mit einem Zitat entfernt oder angelegt, das den Tag nicht nennt. Geschützte Vorgaben hat die App dreimal verteidigt, jedes Mal bei Mistral in `golive-long` und jedes Mal gegen einen eigenen Schluss: zweimal eine neue späteste Endzeit 17:00, einmal das Entfernen von „vormittags“.
- **Haikus Fehler aus B kam nicht vor.** In D und E hat Haiku in keinem der 40 Läufe von `golive-long` den Donnerstag als ausgeschlossen eingetragen (in B 8 von 20). Ob das automatische Entfernen ihn repariert hätte, lässt sich an Haiku deshalb nicht zeigen. Einmal kam das Muster bei GLM vor (D r20): Donnerstag (dazu Montag und Dienstag) als Schluss ausgeschlossen, gestützt auf Pia und Lukas. Als Lukas wegfiel, entfernte die App die drei Schlüsse. Insgesamt hat die App 6 Schlüsse automatisch entfernt, alle bei GLM.
- **GLM besteht mit D und E öfter als mit der Einzelnachricht (73/80).** Der Stand mit expliziter Teilnehmerliste scheint auch unabhängig vom Verlauf zu helfen. Ein Teil kann an Modellversionen hinter dem Gateway liegen, die sich seit dem Lauf small geändert haben könnten. Geprüft ist das nicht.

### Abgleich mit der vorab festgehaltenen Erwartung

1. *Haiku nahe A, D unter A möglich:* nahe A (80/80 und 79/80), keine ungültige Ausgabe.
2. *Mistral und GLM, D, „D bringt nichts“ möglich:* nicht eingetreten. Der Donnerstag blieb überall im Stand, D liegt deutlich über B und C und über A, gegen A aber innerhalb der Intervalle.
3. *E mindestens so gut wie D, soweit der Stand stimmt:* nicht erfüllt, E liegt gleich oder knapp darunter. Der Grund ist der vorab genannte: Ist der Stand falsch, scheitern richtige Vorschläge. Nicht erwartet war, wie oft der Stand falsch war, weil Änderungen abgelehnt wurden oder fehlten, und dass die ignorierten Korrekturen im zweiten Versuch das festschreiben.
4. *Neue Fehlerarten:* eingetreten, aber anders als erwartet. Erfundene Zitate kaum, Formfehler häufig, die Lücke der Löschregel ungenutzt. Neu: Modelle, die dem Stand folgen statt Nele, und ein festgefahrener Lauf.
5. *Haikus B-Fehler als Schluss:* nicht prüfbar, kam nicht vor.

### Abweichungen und Grenzen

- **Ganzes Verfahren, nicht Herkunft allein.** D und E ändern Prompt-Ende, Format, Gedächtnis und Rückmeldungen zugleich, und der Nutzerteil nummeriert Neles Nachrichten. Ein Unterschied zu A lässt sich nicht allein der Herkunft zuschreiben.
- **Nachträglich und zu anderer Zeit.** A bis C liefen einige Stunden vorher. Ob das Gateway inzwischen andere Modellversionen ausliefert, ist nicht geprüft, ebenso wenig, ob es `--effort low` weitergibt.
- **Technik-Test.** Vor dem Tag lief ein Technik-Test auf dem Toy-Szenario, danach wurden Prompt und Regeln noch geändert (Schlüsse brauchen eine Grundlage, Hinweise aus dem Gutachten von Codex). Der Test nach dem Tag war Wiederholung 1 des eigentlichen Laufs mit dem eingefrorenen Stand und zählt mit.
- **Parallelität.** Wie im Lauf small wurde der Gateway-Runner kurz nach dem Start mit höherer Parallelität (12 statt 6) neu gestartet. Unterbrochene Gespräche hinterließen keine Datei und liefen von vorn.
- **Kosten.** Geschätzt aus Tokens mal Listenpreis des Gateways: 6,36 $ für die gespeicherten Läufe (Mistral 4,25 $, GLM 2,11 $), dazu weniger als 0,30 $ für Technik-Tests und beim Neustart verworfene Gespräche. Budget waren 15 $. Haiku: 1,24 $ Listenpreis-Äquivalent laut `claude -p`, über das Abo. Zweite Versuche in E: 25 zusätzliche Aufrufe.
