import { maskPii } from '../../infrastructure/security/piiMasker';
import type { Product } from '../../domain/entities/hotV3';
import type { DbTransaction } from '../../domain/entities/ledger';
import { calculateZesaUnits } from '../../domain/tariffs/zetdcTariffEngine';

interface Sources {
  products(): Promise<Product[]>;
  lastTransaction(): Promise<DbTransaction | undefined>;
}

export async function answerQuestion(input: string, sources: Sources) {
  const question = input.toLowerCase().trim();
  if (/\b(last|failed|failure|status)\b/.test(question)) {
    const tx = await sources.lastTransaction();
    if (!tx) return { answer: 'There is no recent transaction in this session. Check the Vault for transactions saved on your device.', route: 'Vault' };
    const reason = tx.message ? maskPii(tx.message.replace(/\s+/g, ' ').trim()).slice(0, 180) : undefined;
    const language = tx.status === 'FAILED' ? (reason || 'The gateway recorded a failed recharge. Open the Vault for details.')
      : 'The latest recharge is ' + tx.status.toLowerCase() + '. Open the Vault for its current status and receipt.';
    return { answer: language, route: 'Vault' };
  }
  if (/\b(calculate|estimate|kwh|units)\b/.test(question)) {
    const raw = /(?:\$|\busd\s*)\s*(\d+(?:\.\d{1,2})?)(?![\d.])/.exec(question)?.[1]
      ?? /\b(\d+(?:\.\d{1,2})?)\s*usd\b/.exec(question)?.[1];
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000) {
      return { answer: 'Enter a USD amount between $0.10 and $10,000 to estimate ZESA units.', route: 'ZESA' };
    }
    const { kwh, tariffTier } = calculateZesaUnits(amount);
    return { answer: 'The gateway estimates ' + kwh + ' kWh for USD ' + amount.toFixed(2) + ' using ' + tariffTier + '.', route: 'ZESA' };
  }
  if (/\b(zesa|zetdc|stockaccount|wallet)\b/.test(question)) {
    const products = await sources.products();
    const utility = products.filter(item => [24, 41].includes(item.productId)).sort((a, b) => a.productId - b.productId);
    const details = utility.map(item => item.currency + ' product #' + item.productId + ' uses StockAccount #' + item.accountTypeId);
    return { answer: details.length ? details.join('. ') + '. Utility StockAccounts use 0% VAT.' : 'ZESA products are unavailable in the current catalog.', route: 'ZESA' };
  }
  if (/\b(netone|pin|100|airtime)\b/.test(question)) {
    const products = await sources.products();
    const voucher = products.find(item => item.productId === 35);
    const pinless = products.find(item => item.productId === 100);
    const details = [voucher && voucher.name + ' (#35) issues a voucher PIN', pinless && pinless.name + ' (#100) credits the phone directly'].filter(Boolean);
    return { answer: details.length ? details.join('. ') + '.' : 'Those products are unavailable in the current catalog.', route: 'Airtime' };
  }
  return { answer: 'Ask about a ZESA StockAccount, USD electricity units, your last recharge, or NetOne PIN versus Product #100.' };
}
