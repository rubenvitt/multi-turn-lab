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

## Das Fehlerbild aus dem Post kam nicht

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
