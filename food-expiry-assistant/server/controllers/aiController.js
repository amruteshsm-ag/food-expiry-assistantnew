import {
  answerStoreQuestion,
  getAiStatus,
} from '../services/aiAssistantService.js';

export function handleGetAiStatus(_req, res) {
  res.status(200).json({ success: true, data: getAiStatus() });
}

export async function handleAiChat(req, res, next) {
  try {
    const data = await answerStoreQuestion(req.db, req.user, req.body?.question);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
