# CSZ × HOT Recharge App Hackathon — Round 1 Criteria Alignment

**Event:** HOT Recharge App Hackathon (Round 1 App Build)  
**Organizers:** Computer Society of Zimbabwe (CSZ) & HOT Recharge  
**Round 1 Window:** 08 December 2026 – 18 January 2027  
**Grand Prize:** $1,000 USD + Mentorship & Opportunity with HOT Recharge  
**Candidate:** Brian Lupao (Africa University)  

---

## 1. Direct Mapping to Official Round 1 Basic Criteria

| Official Round 1 Criterion | Implementation in Codebase | Current Status |
| :--- | :--- | :--- |
| **1. Consume Official HOT V3 API + 30-Min Bearer Refresh** | `HotRechargeV3Adapter` (`server/src/adapters/hotRechargeV3.ts`) implements `POST /identity/login`, decodes JWT `exp`, and auto-refreshes via `POST /identity/refresh` every 30 minutes (or on `401`). | **✅ Live Verified on `ssl.hot.co.zw`** (`PEND-02` hosts cloud HTTPS gateway for phones) |
| **2. Recommended First Product: `ProductID 100` (USD Pinless)** | Dedicated `Product #100` tab in `AirtimeScreen.tsx` & `useAirtimeViewModel.ts` + unit test in `suite.test.ts`. | **✅ Done & Tested** |
| **3. Check Balance of All 4 StockAccounts** | `GET /account/balance/{AccountTypeId}` integrated into `WalletContext.tsx`, `WalletBalanceBanner.tsx`, and `WalletBalanceGrid.tsx` showing `#1 ZiG`, `#2 ZiG Utility`, `#3 USD`, and `#4 USD Utility`. | **✅ Done & Verified on Physical Phone** |
| **4. Recharge All Networks, Bundles, TelOne, ZESA & Nyaradzo + Dynamic Explorer** | • **MNOs & Bundles:** Econet (`101/7/111/16/47`), NetOne (`102/8/35`), Telecel (`103/6`) via `GET /query/stock/{ProductId}`.<br>• **ZETDC:** `41` (USD) & `24` (ZiG) with meter verification & Lifeline kWh optimizer.<br>• **TelOne:** `30/31/32/40` (Voice, Broadband, LTE — ZiG & USD).<br>• **Nyaradzo:** `15` (ZiG) & `42` (USD) policy verification & payment.<br>• **Dynamic V3 Explorer:** `DynamicCatalogScreen.tsx` auto-renders any V3 product's `requiredOptions` & `metaData`. | **✅ Done & Verified Live** |
| **5. Check Last Transaction(s) for Success and Failure** | `VaultScreen.tsx` + `useVaultViewModel.ts` persist and filter both `SUCCESS` and `FAILED` transactions and re-query `GET /query/transaction/{AgentReference}`. | **✅ Done & Verified Live** |
| **6. Show Tokens and PINs Purchased** | `VaultTokenCard.tsx` & `AirtimeScreen.tsx` display both **20-digit ZETDC electricity tokens** and **16-digit recharge PINs** (`ProductId: 35`) with serial numbers and 1-tap copy/share. | **✅ Done & Verified Live** |
| **7. Sign-Up Matching `hot.co.zw/register` + Rate Limiting & Bot Protection** | `LoginScreen.tsx` mirrors `Account Type`, `Account Name`, `National ID`, `Mobile`, `Email`, `Referred By`, strict PIN, human verification, and `Terms`. `server.ts` enforces per-endpoint rate limits (`register`: 8/min, `login`: 15/min, `recharge`: 45/min) + bot User-Agent guard. | **✅ Done & Mobile Keyboard-Safe** |
| **8. Suggested Stack & MVVM Architecture** | Built in **React Native (Expo 55 / TypeScript)** — an explicitly approved stack portable to iOS/Swift — with **11 dedicated MVVM ViewModels** across every screen in `mobile/src/viewmodels/`. | **✅ 100% Uniform MVVM Complete** |
| **9. Install on Clean Android API 24 (Android 7.0), `<2GB RAM`, Slow CPU** | Signed EAS `.apk` installed on physical Android phone + permanent `/download.html` Judge QR Hub + Hermes bytecode & safe-area ergonomics. | **✅ Signed APK Installed** *(Android 7.0 `<2GB RAM` benchmark in `PEND-04`)* |

---

## 2. Round 1 Presentation Pitch Script

> *"Distinguished judges from the Computer Society of Zimbabwe and the HOT Recharge engineering team:*
>
> *Our Round 1 build delivers the complete HOT Recharge V3 ecosystem in a lean, MVVM-architected React Native application engineered for low-memory Android 7.0 devices and unstable cellular conditions.*
>
> *From our very first integration on **ProductID 100 USD Pinless Airtime**, the application manages all **four regulatory StockAccounts** (`ZiG`, `ZiG Utility`, `USD`, and `USD Utility`), enforces automatic **30-minute JWT refresh-token rotation**, and fulfills **Econet, NetOne, Telecel, dynamic Data Bundles, 16-digit PIN vouchers, TelOne fixed/broadband packages, ZETDC electricity tokens, and Nyaradzo funeral policy payments**.*
>
> *Every transaction—whether **Success or Failed**—can be audited against `/query/transaction/{AgentReference}`, while purchased **20-digit tokens and 16-digit PINs** remain permanently accessible offline in our local vault even during nationwide power blackouts."*
