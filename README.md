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

The Water page can enable native hydration notifications every 90 minutes. Browsers deliver local
reminders while LifeOS is open or running in the background. Closed-app Web Push delivery requires a
push server and is not part of the current static-host deployment.

Settings supports a monthly savings target and dated purchase goals. Finance protects those monthly
requirements before calculating spendable money, uses a conservative 20% reserve in the recommended
daily limit, and warns before new spending exceeds it. The monthly checklist tracks target and goal
contributions.

Credit-card expenses remain separate from cash spending until a payment is recorded. The Cards page
tracks outstanding balances, current-month card spending, credit limits, utilization, expiry renewal
dates, and supports full or custom partial payments.

Card setup intentionally accepts only the last four digits, never a full card number or CVV. AI
enriches reward categories and caps from the card product name, records confidence and verification
notes, and refreshes stale card insights when the Cards page opens in a new month.

Finance provides a nearby monthly savings-target control. The target never changes the visible total
corpus and is not recorded as an expense or savings transaction. It is used only to constrain safe
daily spending so that amount can remain at month end. Income, expense, card-payment, and target
changes immediately recalculate local spending limits. Dirty data triggers Gemini at most once per hour.
The last successful AI plan remains visible after failures, and each result stays below the target-safe cap.

At the start of a new month, LifeOS attempts to create the previous month's coach review automatically.
It stores aggregate outcomes, successful decisions, overspending patterns, and AI observations in
IndexedDB. Users can add corrections or context to each review; the latest feedback is included in
future monthly and daily AI suggestions. Everything stays on the current device unless the user
exports a backup or sends an AI request with the configured key.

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
