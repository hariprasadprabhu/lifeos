# LifeOS

LifeOS is an offline-first personal finance and health PWA. Application records stay in
Dexie-managed IndexedDB on the current device. AI features call Gemini directly from the client
only when the user supplies a local API key.

## Run

```powershell
npm install
npm start
```

Open `http://127.0.0.1:4200`.

## Production build

```powershell
npm run build
```

Deploy `dist\lifeos\browser` to an HTTPS static host. Configure the host to serve `index.html` for
unknown routes so direct links such as `/briefing` and `/water` work.

## Core routes

- `/home` - daily budget, health, and savings overview
- `/finance` - expense entry and monthly investment checklist
- Monthly income - salary, bonus, share profit, and other income
- `/briefing` - glanceable Apple Shortcuts morning view
- `/cards` - credit card rewards and AI purchase recommendations
- `/health` - AI meal analysis and nutrition tracking
- `/water` - quick water logging for Apple Shortcuts
- `/coach` - structured monthly AI review
- `/settings` - profile, theme, Gemini, and JSON backup controls

## Storage and privacy

Dexie creates the `lifeos` IndexedDB database with profile, expense, checklist, card, meal, water,
and AI report tables. Export and import are available in Settings. AI reports send only aggregated
monthly totals. The Gemini API key is never hardcoded and remains in local IndexedDB.

Credit card purchases are tracked separately and appear as unpaid card balances. They do not reduce
the available salary budget until the user marks that card payment as paid. The settlement is then
deducted from the current month's budget without removing the original purchase record.

The onboarding salary becomes the first Salary entry for the onboarding month. Each new month starts
at zero and does not inherit income from the profile or previous month. Every Salary, Bonus, Share
profit, and Other entry adds to its selected month's income. Previous-month totals remain available
through the month selector and closeout summary. On the first app open of the new month, LifeOS
shows a closeout prompt. The user can add or edit previous-month expenses before confirming the
closeout. The new month's expense view becomes active after that confirmation. Income and expense
records can be edited in Finance.
Past months open read-only. Select "Enable editing" and confirm before adding or modifying their
income, expenses, checklist items, or card payments.
