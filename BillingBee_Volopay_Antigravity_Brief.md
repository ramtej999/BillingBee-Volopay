# BillingBee → Volopay Assignment: Antigravity Brief

## Purpose
Adapt the existing BillingBee medical-shop management project for the Volopay Product & Tech assignment. Work in the duplicated folder `BillingBee-Volopay`, never the original project.

## Important constraints
- Deadline target: December 14.
- Minimize Antigravity credit usage.
- Do not perform broad repeated inspections, redesigns, or speculative refactors.
- Do not modify the original BillingBee folder.
- Do not install packages or edit files until explicitly instructed.
- Do not expose, print, or copy secrets from `.env`, credentials, tokens, signing keys, or local databases.
- The mobile app must remain intact; do not require Android Studio/emulator setup for the assignment.
- Volopay requires a live web app, an MCP connection usable from Claude, the ability to see/edit records created through Claude, and no AI model/API inside the product.

## What is known from the supplied BillingBee ZIP
The project root is `BillingBee/`. The visible source inventory includes:

```text
BillingBee/
├── app/
│   ├── (tabs)/
│   │   ├── add.tsx
│   │   ├── dues.tsx
│   │   ├── export.tsx
│   │   ├── index.tsx
│   │   └── _layout.tsx
│   └── _layout.tsx
├── assets/images/
│   ├── branding-logo.jpg
│   ├── theme-dark.png
│   ├── theme-light.png
│   └── theme-system.png
├── components/ui/
│   ├── Button.tsx
│   ├── Card.tsx
│   ├── icon-symbol.ios.tsx
│   ├── icon-symbol.tsx
│   └── Input.tsx
├── constants/theme.ts
├── context/theme-context.tsx
├── database/
│   ├── billsRepo.ts
│   ├── db.ts
│   ├── duesRepo.ts
│   ├── orderFormRepo.ts
│   ├── productsRepo.ts
│   └── salesRepo.ts
├── hooks/
│   ├── use-color-scheme.ts
│   └── use-color-scheme.web.ts
├── utils/validation.ts
├── app.json
├── eas.json
├── expo-env.d.ts
├── metro.config.js
├── package.json
├── package-lock.json
└── tsconfig.json
```

The ZIP also contains generated/cache and Git metadata folders such as `.expo/` and `.git/`; these are not application source and should be excluded from source inventory and any new deployment work.

## Technology confirmed from the supplied project description / package metadata
- React Native + Expo + TypeScript.
- Local SQLite database is used by the current mobile app (see `database/db.ts` and repository files).
- Existing data/business repositories: bills, dues, order forms, products, sales.
- No existing Node.js/Express backend or Supabase backend has been established from the supplied source inventory.

## Likely reusable business logic
Review and reuse only after targeted inspection of these exact files:
- `database/billsRepo.ts` — bill operations.
- `database/duesRepo.ts` — customer dues / outstanding balance operations.
- `database/productsRepo.ts` — product records / stock operations.
- `database/salesRepo.ts` — sales operations.
- `database/orderFormRepo.ts` — supplier/order form operations.
- `utils/validation.ts` — validation rules.

Do not assume these files can be imported unchanged into a web/backend runtime: check whether they depend on Expo/SQLite/mobile-only APIs. Preserve business rules and calculations when porting.

## Recommended minimal Volopay implementation direction
1. Keep the original mobile app untouched.
2. Build a small browser-accessible web dashboard for a focused subset of BillingBee (customers/products/sales or bills/dues; choose the smallest complete workflow).
3. Store the shared demo data in a hosted database (Supabase/PostgreSQL is the intended choice), not only on the phone.
4. Build a small Node.js backend and remote MCP server exposing a few safe tools, for example:
   - `list_products`
   - `create_product` (only if product workflow is selected)
   - `list_customers` / `create_customer`
   - `create_sale` or `create_bill`
   - `record_payment` / `get_customer_dues`
5. Claude calls those tools; the backend validates inputs and writes to the database; the web dashboard reads and edits the same records.
6. No Groq, OpenAI, Anthropic API key, model inference, or AI SDK inside the product. Claude is the external client using MCP.
7. Deploy the web app and remote MCP endpoint over HTTPS; provide the live app URL, MCP URL, test access if needed, and a short connection guide.

## Do not do these things
- Do not rebuild or reconfigure the Expo mobile app for Android.
- Do not migrate every mobile feature. One complete, reliable end-to-end workflow is better.
- Do not add AI features, autonomous messaging, payment gateway integration, or complex analytics unless essential and already reliable.
- Do not claim any feature works until tested end-to-end.
- Do not modify the project based only on assumptions in this brief.

## Single-command source file inventory (PowerShell)
Run this from the duplicated project root in the Antigravity terminal to list source files only. It does not open file contents or modify anything:

```powershell
Get-ChildItem -Path . -Recurse -File -Force | Where-Object { $_.FullName -notmatch '\\(\.git|\.expo|node_modules|android|ios|dist|build)\\' -and $_.Name -notmatch '^\.env($|\.)' } | ForEach-Object { Resolve-Path -Relative $_.FullName } | Sort-Object
```

## Antigravity instruction
Use this brief as the working context. For the first pass, do ONLY the single-command file inventory above and compare the resulting paths against the inventory in this brief. Do not inspect every file again. Report only missing/extra paths and any mismatch in the project root. Then STOP and wait for the next instruction. No code changes, no package installation, no redesign, no broad scans.
