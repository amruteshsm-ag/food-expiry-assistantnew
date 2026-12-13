import {
  answerInventoryQuestion,
  getAiStatus,
} from '../services/aiAssistantService.js';

export function handleGetAiStatus(_req, res) {
  res.status(200).json({ success: true, data: getAiStatus() });
}

export async function handleAiChat(req, res, next) {
  try {
    const result = await answerInventoryQuestion(req.db, req.user, {
      question: req.body?.question,
      storeId: req.body?.storeId,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
