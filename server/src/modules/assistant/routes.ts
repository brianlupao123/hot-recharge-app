import { Router } from 'express';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { AppServices, requestDatabase, requestGateway } from '../serviceContext';
import { answerQuestion } from './service';

export function assistantRoutes(services: AppServices) {
  const router = Router();
  router.get('/assistant/ask', asyncHandler(async (req, res) => {
    const question = req.query.q;
    if (typeof question !== 'string' || !question.trim() || question.length > 200) {
      throw new HttpError(400, 'Enter a question of up to 200 characters.');
    }
    const gateway = requestGateway(req, services);
    const database = requestDatabase(req, services);
    const answer = await answerQuestion(question, {
      products: () => gateway.getProducts(),
      lastTransaction: () => req.user ? database.store.read(state => state.transactions
        .find(item => item.userId === req.user?.id)) : Promise.resolve(undefined)
    });
    res.json({ success: true, ...answer });
  }));
  return router;
}
