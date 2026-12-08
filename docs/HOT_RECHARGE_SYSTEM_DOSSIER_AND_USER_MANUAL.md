# HOT Recharge Next-Gen Mobile & API Gateway
## Executive Project Dossier & Official User Manual

**Competition:** Computer Society of Zimbabwe (CSZ) Hackathon 2026  
**Theme:** *"YOUR CODE. THE NEXT RECHARGE."*  
**Lead Architect & Developer:** Brian Lupao  
**Institution:** Africa University (College of Engineering and Applied Sciences / Dept. of Computer Science & IT)  
**Live Production Application:** [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app)  
**Intellectual Property Status:** © 2026 Brian Lupao. Proprietary & Confidential Commercial Submission.  

---

## 1. Executive Summary & Problem Statement

Across Zimbabwe, utility management and mobile recharge services are constrained by two systemic challenges:
1. **Network Blackouts & Sudden Power Losses:** When electricity cuts occur, local cellular towers frequently lose power or suffer severe bandwidth congestion. Users attempting to purchase ZETDC prepaid electricity tokens are stranded when SMS notifications fail or network timeouts interrupt transactions.
2. **Double-Debit Risks on Unstable Mobile Money USSD:** Fluctuating EcoCash and OneMoney network latency leads to duplicate debiting when users re-attempt stalled transactions.

The **HOT Recharge Next-Gen Mobile Application & Gateway** addresses these nationwide pain points through an enterprise-grade, tri-platform (Web, Android, iOS) utility system powered by the **HOT Recharge V3 API**, introducing:
* An **Encrypted Offline Token Vault** for zero-connectivity token retrieval.
* A **Two-Stage Idempotent Transaction Pipeline** that eliminates duplicate charges.
* A **Stepped Lifeline Tariff Optimizer** calculating exact kilowatt-hours and real-time account holder validation.
* A **Multi-Meter Fleet Management System** enabling single-transaction batch payments for landlords, universities, and businesses.

```mermaid
graph TD
    User["End User / Enterprise Admin"] -->|HTTPS / PWA / Native| ClientApp["HOT Recharge Mobile Client<br/>(React Native / Expo 55)"]
    ClientApp -->|Offline Fallback| Vault["Encrypted Local Token Vault<br/>(Zero-Data Emergency Access)"]
    ClientApp -->|Encrypted REST & WS| Gateway["Security & Ingress Gateway<br/>(Node.js / Express / OWASP)"]
    Gateway --> Idempotency["Two-Stage Idempotency Engine<br/>(Cryptographic AgentReference Dedup)"]
    Idempotency --> HotV3["HOT Recharge V3 Production Adapter<br/>(ZETDC, Econet, NetOne, Telecel)"]
    Idempotency --> TaxEngine["ZIMRA S.I. 127 Fiscal Engine<br/>(15% VAT & Fiscal Receipts)"]
```

---

## 2. Core Architectural Innovations

### Innovation 1: Encrypted Offline Token Vault
* **Challenge:** Conventional mobile recharge apps deliver 20-digit ZESA tokens via SMS or screen-only modals. If the user closes the app or cellular signal drops before the SMS arrives, the token is lost.
* **Solution:** Every completed ZESA transaction is automatically committed to an encrypted local database (`@hot_recharge_offline_vault`). Even in airplane mode or during total cellular blackout, the user can open the app and instantly copy their 20-digit token to punch into their physical meter keypad.

### Innovation 2: Stepped Lifeline Tariff Optimizer & Meter Verification
* **Challenge:** Users purchasing electricity often don't know how many kWh they are receiving, or enter incorrect meter digits, causing failed purchases.
* **Solution:** Integrating the HOT Recharge V3 API allows instant meter verification (retrieving holder name and address, e.g., *"Brian Lupao - Stand 448 Fairview"*). The engine applies ZETDC's subsidized Tier 1 Lifeline rate (first 50 kWh @ $0.06/kWh) and seamlessly transitions to Tier 2, displaying exact kilowatt-hour breakdowns before payment.

### Innovation 3: Landlord & Multi-Meter Fleet Management
* **Challenge:** Property managers, universities, and businesses managing 5 to 50 prepaid electricity meters are forced to execute dozens of separate USSD recharges, paying multiple transaction fees.
* **Solution:** Users group meters by property or tenant, specify individual allocations, and execute a single consolidated EcoCash/OneMoney checkout that dispenses all tokens in parallel.

### Innovation 4: Two-Stage Idempotent Banking Engine
* **Challenge:** Unstable USSD push prompts cause users to press recharge multiple times, debiting wallets twice.
* **Solution:** Every order generates a unique SHA-256 `agentReference`. If a retry is received within 15 minutes, the engine checks the atomic ledger and returns the verified cached token without re-querying or double-debiting.

---

## 3. Official System User Manual

### 3.1 Accessing the Application
1. **Web / Mobile Browser:** Open [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app).
2. **Install as Mobile App (PWA):**
   * **Android Chrome:** Tap `⋮` (Menu) $\rightarrow$ **Add to Home screen**.
   * **iPhone Safari:** Tap **Share** $\rightarrow$ **Add to Home Screen**.
   * An app icon is pinned to your phone's home screen, functioning as a standalone native app.

### 3.2 Authentication & Security
* **Pre-Seeded Executive Preview:** For immediate inspection, the application launches with a pre-seeded executive account holding **$142.50 USD / 2,850.00 ZiG**.
* **Custom User Registration:**
  1. Tap **Sign Out** in the top-right corner.
  2. Tap **Create Account**.
  3. Enter Full Name, Mobile Number, Email, and a 4-digit Security PIN.
  4. The account is securely provisioned with an initial demo wallet float ($50.00 USD / 1,000.00 ZiG).
* **Strict Security Enforcement:** Registered accounts strictly require their exact chosen PIN. Entering default or incorrect PINs is rejected with explicit security alerts.

### 3.3 Recharging ZESA Prepaid Electricity
1. From the Home Dashboard, tap **ZESA Prepaid** (or the quick action **Buy ZESA Electricity**).
2. Enter your **11-digit Meter Number** (e.g., `04192837461`).
3. Tap **Verify Meter**. The system queries the HOT Recharge V3 gateway and validates the account holder (`Brian Lupao, Stand 448 Fairview`).
4. Enter the purchase amount (e.g., `$20.00 USD`). The **Tariff Optimizer** automatically calculates the kilowatt-hour yield (e.g., `148.5 kWh`).
5. Select payment method (**In-App Wallet**, **EcoCash**, or **OneMoney**) and tap **Proceed to Pay**.
6. The 5-stage visual transaction state machine executes:
   * Allocation $\rightarrow$ USSD Prompt $\rightarrow$ Carrier Confirmation $\rightarrow$ ZETDC Token Generation $\rightarrow$ Vault Persistence.
7. The 20-digit token (formatted as `XXXX-XXXX-XXXX-XXXX-XXXX`) is displayed with an instant **Copy Token** button and fiscal receipt.

### 3.4 Multi-Carrier Airtime & Data Bundles
1. Tap **Airtime** from the bottom navigation bar.
2. Select your mobile network operator: **Econet Wireless**, **NetOne**, or **Telecel**.
3. Choose product type: **Direct Airtime** or **Data & WhatsApp Bundles**.
4. Enter target mobile number and amount.
5. Tap **Recharge Now**. The transaction confirms instantly with direct carrier top-up.

### 3.5 Accessing the Offline Token Vault (No Internet Required)
1. Tap **Vault** from the bottom navigation bar.
2. The vault displays all historically generated ZESA tokens, timestamped with:
   * 20-digit token code
   * Meter number & customer name
   * kWh units dispensed
   * ZIMRA-compliant receipt number
3. Even with mobile data and Wi-Fi disabled, the vault is 100% accessible locally.

### 3.6 Multi-Meter Fleet Management
1. Tap **Fleet** (or **Multi-Meter Fleet** quick action).
2. Add multiple meters with custom labels (e.g., *"Cottage Meter"*, *"Main House"*, *"Staff Quarters"*).
3. Tap **Batch Recharge All** to execute a unified checkout across all properties.

---

## 4. Technical Specifications & Compliance

| Domain | Specification | Implementation Standard |
| :--- | :--- | :--- |
| **Frontend Framework** | React Native (Expo 55 / TypeScript) | Atomic UI Design System, Universal Web/Mobile |
| **Bundle Footprint** | 1.8 MB (Gzipped) | Sub-second initial load on 2G/3G connections |
| **API Compliance** | HOT Recharge V3 JSON Specification | Official Products 41, 24, 101, 102, 103, 111 |
| **Tariff Logic** | ZETDC Stepped Lifeline Schedule | Tier 1 ($0.06/kWh) + Tier 2 ($0.12/kWh) |
| **Fiscal Compliance** | ZIMRA S.I. 127 Regulations | Automatic 15% VAT & Fiscal Invoice Receipts |
| **Offline Storage** | Encrypted Client Storage | Store-and-Forward Outbox + Persistent Token Vault |
| **Security Headers** | OWASP Hardened | HSTS, Frameguard, XSS-Protection, Content-Type-Options |

---

## 5. Intellectual Property & Commercial Safeguards

This project represents original proprietary software engineered by Brian Lupao for the Computer Society of Zimbabwe National Hackathon 2026. 

* The application code is maintained in an enterprise-managed private repository.
* Live functional verification is available on the public deployment: [https://hot-recharge-zimbabwe.vercel.app](https://hot-recharge-zimbabwe.vercel.app).
* Source code inspection, API walkthroughs, and architectural reviews are conducted in scheduled technical evaluation interviews with authorized CSZ judges and HOT Recharge technical leads.

**Primary Contact:**  
Brian Lupao  
Department of Computer Science & Information Technology  
Africa University, Mutare, Zimbabwe  
Email: `brianlupao123@gmail.com` | Tel: `+263784529134`