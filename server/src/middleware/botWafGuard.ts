import type { RequestHandler } from 'express';

export const botWafGuard: RequestHandler = (req, res, next) => {
  const userAgent = req.get('User-Agent');
  if (!userAgent || /sqlmap|nikto|masscan/i.test(userAgent)) {
    res.status(403).json({ success: false, error: 'Automated bot request blocked by HOT Recharge Gateway WAF.' });
    return;
  }
  next();
};
