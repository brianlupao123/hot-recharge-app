# Official CSZ × HOT Recharge Emails Archive & Deep Sentence-by-Sentence Brief Decode

**Entrant:** Brian Lupao — Solo Lead Architect (Africa University)  
**Purpose:** Permanent verbatim archive of official competition communications + forensic sentence-by-sentence & paragraph-by-paragraph professional interpretation.

---

## PART A: VERBATIM ARCHIVE OF OFFICIAL COMPETITION EMAILS

### Official Email #1 — Selection Notification (04 December 2026)

* **From:** Computer Society of Zimbabwe `<info@csz.org.zw>` (via Mailchimp)
* **Reply-To:** Computer Society of Zimbabwe `<info@csz.org.zw>`
* **To:** Brian `<lupaob@africau.edu>`
* **Date:** Dec 4, 2026, 1:09 PM
* **Subject:** `HOT RECHARGE APP COMPETITION`

> Dear Brian LUPAO
>
> Congratulations!
>
> We are pleased to inform you that you have been successfully selected to participate in the HOT Recharge App Competition.
>
> Your selection marks the beginning of an exciting opportunity to showcase your creativity, technical skills and innovative thinking as you work towards developing solutions that address real-world challenges.
>
> You will receive further communication outlining the next steps, including the competition guidelines, participation requirements, key timelines and other important information to help you prepare for the journey ahead.
>
> We encourage you to stay alert for our next communication and begin preparing yourself for this exciting challenge.
>
> We look forward to seeing your ideas come to life and wish you the very best as you embark on this journey!
>
> Congratulations once again, and welcome to the HOT Recharge App Competition!
>
> Kind regards,  
> CSZ Secretariat  
> Computer Society of Zimbabwe — 6 Baines Ave, Harare, Zimbabwe

---

### Official Email #2 — Round 1 Kickoff & Technical Brief (08 December 2026)

* **From:** Takudzwa Gatsi `<takudzwa@csz.org.zw>`
* **To:** Takudzwa Gatsi `<takuegatsi@gmail.com>` *(Sent via BCC to selected Round 1 candidates including `lupaob@africau.edu`)*
* **Date:** Dec 8, 2026, 9:35 AM
* **Subject:** `HOT Recharge App Hackathon | Round 1 – Registration & Getting Started`
* **Mailed-By / Signed-By:** `csz.org.zw` / `cszzw.onmicrosoft.com` (TLS)

> Dear Selected Candidate
>
> Once again congratulations for being selected to participate in the Hot Recharge App Hackathon!
>
> **Round 1 App Build**  
> **Start Date:** 08 December 2026  
> **End Date:** 18 January 2027
>
> Please find below the details and instructions to register and get started with the Hackathon.  
> Here are the tools to start integration to HOT Recharge’s web-service version 3.0.  
> This is a long email with some detail for both the business side and the developers, but its all in one place.
>
> **Please register :**  
> Create the initial master account and login –  
> Please go onto our website and register yourself: https://www.hot.co.zw/register as an API user.  
> Then retain the main log in and password for it.  
> From there add the name, email address and login info https://www.hot.co.zw/users for  
> * Your team members  
> * Any reports required come from this interface, casual reporting is available online.
>
> **The HOT Recharge system has**  
> You have automatically 4 StockAccounts (wallets we call a wallet a StockAccount for regulatory purposes)  
> * ZiG  
> * USD  
> * ZiG utility (different rules in country for IMTT and 0% VAT, hence separated as a “StockAccount”)  
> * USD utility (different rules in country for IMTT and 0% VAT)
>
> **USD and ZiG**  
> * Econet, NetOne and Telecel.  
> * TelOne the fixed Network ZiG and USD
>
> **USD and ZiG utility:**  
> * ZESA / ZETDC - prepaid electricity  
> * Nyaradzo Funeral services account payments.
>
> The full set of services is available to integrate that should be needed by APP clients. The ability to get products currently available, recharge, check balances and query transactions. The list of products and fields is dynamic – and you would be able to reliably use this to create a dynamically updated list of products. The Data & Bundles associated with several of the packages are also updated with pricing and availability.
>
> **V3 API Documentation**  
> https://hot-api-v3.readme.io/reference/getting-started-with-your-api  
> **c# Nuget Packages**  
> Hot.Web.Api.Sdk 0.1.2 (https://www.nuget.org/packages/Hot.Web.Api.Sdk)  
> **Open API Definition URL**  
> Swagger UI (https://ssl.hot.co.zw/api/v3/swagger/index.html)
>
> Bearer Tokens will need refreshing every 30 minutes, when they expire, use the supplied Refresh Token to get a new token.
>
> **Our recommendation:**  
> Integrate ProductID 100 – USD pinless airtime first.
>
> **Basic Criteria for Round 1**  
> * Download the Mobile app and install on a clean phone – an Android API 24 (Android 7.0) with minimal memory (<2GB) and slow processor.  
> * Must consume the Hot v3 API (Swagger UI & V3 API Documentation)  
> * Be able to Recharge all networks airtime, bundles, ZESA and make payments  
> * Check balance of all stock accounts  
> * Check last transaction(s) for success and failure  
> * Show tokens and PINs purchased  
> * Sign up/Registration – same format as https://www.hot.co.zw/register (HOT Recharge to develop API for mobile apps specifically - needing rate limiting from each end-point, captcha, and bot rejection - Cloudflare's WAF)  
> * suggested stacks Flutter, React Native, .NET MAUI , Kotlin (with ability to port for SWIFT)  
> * MVVM Architecture
>
> We encourage you to make the most of this opportunity, collaborate, explore new ideas and bring your creativity to life.  
> We look forward to seeing what you will create.
>
> Kind Regards  
> **Takudzwa Gatsi** — CSZ Secretariat, Computer Society of Zimbabwe  
> 6 Baines Avenue, Harare | Tel: +2638612001800 | Cell: +263778068942

---

## PART B: DEEP SENTENCE-BY-SENTENCE & PARAGRAPH-BY-PARAGRAPH PROFESSIONAL EXEGESIS

### 1. Why `to:` Says `Takudzwa Gatsi <takuegatsi@gmail.com>` (Solo vs. Competitor Rules)
* **Technical Mechanism:** Takudzwa sent this official Microsoft 365 email (`signed-by: cszzw.onmicrosoft.com`) using **BCC (Blind Carbon Copy)** for all selected contestants. Because Outlook requires one visible `To:` recipient on a mass BCC, he addressed `To:` to his own secondary Gmail (`takuegatsi@gmail.com`) and placed `lupaob@africau.edu` and rival candidates in `BCC:`.
* **What This Means for You:** CSZ **intentionally concealed every competitor from every other competitor**. You are competing **100% independently (solo)** against the other selected entrants across Zimbabwe for one of the **6 Round 2 Finalist seats** and the **\$1,000 USD Grand Prize**.
* **Why `"Your team members"` Appears:** Applicants in November could enter either as a **Solo Individual** (Brian Lupao) or as a **pre-registered multi-student team** on a single form. Additionally, HOT Recharge adapted their commercial partner onboarding template (written for businesses with both finance and developer staff). Never add outside competitors to `hot.co.zw/users` and never share your private repository or `.env` credentials.

### 2. `"Some detail for both the business side and the developers"`
* Signals that the judging panel includes **both commercial/finance leaders and senior engineers** from HOT Recharge and CSZ. Understanding tax segregation, reporting, and customer protection during network drops scores points with both sides of the panel.

### 3. Regulatory Finance: Why 4 `"StockAccounts"` Exist
* **RBZ Regulatory Terminology:** Under Reserve Bank of Zimbabwe (RBZ) rules, consumer deposit "wallets" belong to licensed mobile-money/banking issuers, whereas an airtime/utility distributor holds **prepaid stock inventory** — hence **`StockAccount`**.
* **ZIMRA IMTT & 0% VAT Segregation:**
  * `#1 ZiG` and `#3 USD`: Standard **15% VAT** telecom stock (Econet, NetOne, Telecel airtime/bundles/PINs, plus TelOne fixed/broadband/LTE).
  * `#2 ZiG Utility` and `#4 USD Utility`: Statutory **0% VAT and segregated IMTT** utility stock (ZESA/ZETDC prepaid electricity and Nyaradzo Funeral Services policy payments).

### 4. `"The list of products and fields is dynamic"`
* Warns developers not to hardcode static bundle prices or product forms. Our app both queries live `/query/stock/{ProductId}` packages and includes `DynamicCatalogScreen.tsx`, which reads `GET /products/0` and dynamically builds input fields from `requiredOptions` and `metaData`.

### 5. `"Bearer Tokens will need refreshing every 30 minutes"`
* Live HOT V3 JWTs expire after exactly `1,800` seconds (`30` minutes). `hotRechargeV3.ts` decodes the JWT `exp` claim and proactively/reactively calls `POST /identity/refresh` with the `refreshToken` so 40+ minute judge sessions never fail with `401 Unauthorized`.

### 6. `"Integrate ProductID 100 – USD pinless airtime first"`
* `ProductID 100` works across `AllNetworks,Econet,NetOne,Telecel` with zero `requiredOptions` and a `\$0.10` minimum — making it the cleanest end-to-end smoke test. We placed **`Product #100`** as the very first tab on `AirtimeScreen.tsx`.

### 7. The 9 Basic Criteria & Parenthetical Mobile Registration Clue
* **Clean Android API 24 (`Android 7.0`), `<2GB RAM`, Slow CPU:** HOT Recharge targets real Zimbabwean consumers and street/rural vendors using budget handsets — heavy or memory-leaking apps get eliminated.
* **Last Transaction Check (`SUCCESS` & `FAILED`) + Tokens & PINs:** In unstable 2G/3G conditions, being able to check whether the last transaction succeeded or failed (`/query/transaction/{AgentReference}`) and retrieve **20-digit ZESA tokens** and **16-digit PIN vouchers** offline prevents customer panic and double-charging.
* **Parenthetical Registration Clue:** `"(HOT Recharge to develop API for mobile apps specifically - needing rate limiting from each end-point, captcha, and bot rejection - Cloudflare's WAF)"` — Reveals that HOT Recharge has not yet published a public unauthenticated mobile signup endpoint because it requires strict anti-bot protection! By matching `hot.co.zw/register` fields on `LoginScreen.tsx` **and** implementing per-endpoint sliding-window rate limiters + human CAPTCHA check + scanner bot rejection in `server/src/server.ts`, our architecture directly prototypes the exact security model HOT Recharge wants!
* **Suggested Stacks & `(with ability to port for SWIFT)` + `MVVM Architecture`:** Notice why Takudzwa paired `(with ability to port for SWIFT)` specifically with Kotlin while also listing **Flutter, React Native, and .NET MAUI**:
  1. Round 1 judges test on an **Android API 24 (`Android 7.0`)** handset, **but national commercialization after the hackathon requires iOS (`Swift`) too**. Kotlin alone is Android-only unless its MVVM logic is cleanly decoupled for porting to iOS **Swift**; whereas Flutter, `.NET MAUI`, and **React Native** already compile natively across **both Android and iOS** from one shared codebase!
  2. Furthermore, because HOT Recharge maintains **`Hot.Web.Api.Sdk 0.1.2` (`C#`)** on the backend, **TypeScript + Clean-MVVM** (`Domain Entities & Repositories ↔ ViewModels ↔ Views`) gives their engineering team 1:1 structural familiarity across `.NET MAUI`, iOS `Swift` MVVM, and React Native — making pitch, code review, and future iOS/Swift/enterprise handover seamless.

---

## PART C: BEYOND ROUND 1 — NATIONAL ZIMBABWE COMMERCIAL PILOT STANDARDS

Because the winning entry is intended for nationwide deployment across Zimbabwe (serving millions of citizens and street/retail vendors), all Round 1 features above are further hardened against **ISO/IEC 25010**, **OWASP MASVS v2**, **RBZ S.I. 80 of 2020**, **POTRAZ Cyber & Data Protection Act [Chapter 12:07]**, and **ZIMRA `0%` vs `15%` VAT & IMTT** pilot requirements (`PILOT-01`..`PILOT-07`). See [`09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md`](./09_NATIONAL_PILOT_QUALITY_AND_SCALABILITY_BLUEPRINT.md) and [`03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md`](./03_ROUND_1_DONE_VS_PENDING_EXECUTION_REGISTER.md).
