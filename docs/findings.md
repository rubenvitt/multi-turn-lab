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
