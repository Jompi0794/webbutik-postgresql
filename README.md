# Webbutik med PostgreSQL

En webbutik där det mesta av logiken ligger i databasen: priser, rabatter, lagersaldo och ordrar.
Kunder kan söka varor, handla och se sina ordrar. En admin hanterar varor, lager, rabatter och
bekräftar ordrar.

Kursprojekt i databaser på civilingenjörsprogrammet i datateknik, Malmö universitet, hösten 2026.
Gjort i par.

## Vad jag gjorde och vad AI gjorde

- **Jag** utformade databasen: tabeller, regler och logiken för ordrar, transaktioner, lager och
  rabatter. Det är SQL-delen i `sql/` som projektet handlar om för mig.
- **AI (Claude)** skrev JavaScript-koden och webbgränssnittet utifrån den planen, och användes som
  stöd även i övriga delar.

## Det intressanta i databasen

- **Lagret kan inte bli negativt.** En trigger låser varans rad med `FOR UPDATE`, kontrollerar
  saldot och drar av antalet. Köper två kunder den sista varan samtidigt får den ena ett fel.
- **Ett köp är en transaktion.** Misslyckas en orderrad sparas inget av ordern.
- **Bekräftade ordrar är skyddade.** En trigger stoppar ändring och borttagning av ordern. Tas en
  obekräftad order bort läggs varorna tillbaka i lagret.
- **Rabatter gäller per period.** Överlappar flera rabatter används den högsta. Priset på en order
  räknas med rabatten som gällde vid köpet.
- **Statistik med fönsterfunktion.** Mest sålda produkt per månad tas fram med `rank()`.

## Starta

Kräver Node.js 18+ och en egen PostgreSQL-databas.

1. Skapa en tom databas, till exempel `webbutik`.
2. Kopiera `.env.example` till `.env` och fyll i dina uppgifter.
3. Kör:

```bash
npm install
npm run db:reset
npm run web
```

Öppna sedan http://localhost:3000. `npm start` ger samma funktioner i terminalen.

> `npm run db:reset` tar bort och bygger om projektets tabeller i schemat `onlineshop`.

### Testkonton

Påhittade konton som skapas av `sql/03_seed.sql`.

| Roll | E-post | Lösenord |
|---|---|---|
| Admin | `admin@shop.se` | `admin123` |
| Kund | `anna@mail.se` | `anna123` |
| Kund | `erik@mail.se` | `erik123` |

## Struktur

| Mapp | Innehåll |
|---|---|
| `sql/` | Tabeller, funktioner, vyer, triggers och testdata |
| `src/` | Terminalprogram och databasanslutning |
| `web/` | Webbserver med JSON-API och webbsida |
| `scripts/` | Bygger om databasen |

## Begränsningar

- Ett skolprojekt, inte gjort för riktig drift. Lösenord hashas med SHA-256 och salt. I ett riktigt
  system skulle jag använda bcrypt eller Argon2.
- Ändras en varas grundpris ändras även priset på gamla ordrar, eftersom priset inte sparas på
  orderraden.
- Inga automatiska tester.
