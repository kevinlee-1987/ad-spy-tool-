import { Router } from 'express';
import { generateJSON, modelOf, PROVIDERS } from '../llm/index.js';

const router = Router();

// 用最小 prompt 验证 key 是否能调通(花费 ~$0.00001)
router.post('/test', async (req, res) => {
  const { provider = 'gemini', api_key } = req.body || {};
  if (!api_key) {
    return res.status(400).json({ ok: false, error: '缺少 api_key' });
  }
  if (!PROVIDERS.includes(provider)) {
    return res.status(400).json({ ok: false, error: `未知 provider=${provider}` });
  }

  try {
    const result = await generateJSON({
      provider,
      apiKey: api_key,
      prompt: 'Return exactly this JSON object: {"ok": true}',
      timeoutMs: 20_000,
    });
    return res.json({ ok: true, provider, model: modelOf(provider), sample: result });
  } catch (e) {
    return res.status(400).json({ ok: false, error: e.message || String(e) });
  }
});

export default router;
