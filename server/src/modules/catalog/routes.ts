import { Router } from 'express';
import { DATA_BUNDLES } from '../../infrastructure/hot-v3/hotV3FallbackCatalog';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestGateway } from '../serviceContext';

export function catalogRoutes(services: AppServices) {
  const router = Router();
  router.get('/products', asyncHandler(async (req, res) => {
    const productId = req.query.productId === undefined ? undefined : Number(req.query.productId);
    if (productId !== undefined && (!Number.isSafeInteger(productId) || productId < 0)) throw new HttpError(400, 'Valid numeric productId is required.');
    const products = await requestGateway(req, services).getProducts(productId, req.query.forceRefresh === 'true');
    res.json({ success: true, count: products.length, products });
  }));
  router.get('/stock/:productId', asyncHandler(async (req, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isSafeInteger(productId) || productId < 1) throw new HttpError(400, 'Valid numeric productId is required.');
    const stock = await requestGateway(req, services).getProductStock(productId, req.query.forceRefresh === 'true');
    res.json({ success: true, productId, count: stock.length, stock });
  }));
  router.get('/bundles', (_req, res) => { res.json({ success: true, bundles: DATA_BUNDLES }); });
  return router;
}
