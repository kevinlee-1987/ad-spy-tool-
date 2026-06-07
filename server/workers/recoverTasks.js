import db from '../db.js';
import { enqueueUserTask, bus, TASK_EVT, registerAbort, clearAbort, isAborted } from '../queue.js';
import { runSearchTask } from './searchWorker.js';
import { getUserKey } from '../routes/settings.js';
import { rebuildHeatForUser } from '../heatRebuild.js';

const KEY_FIELD = { searchapi: 'searchapi_key', metapi: 'metapi_key', meta: 'meta_token' };

// 服务器重启后,把还在 'pending' 的任务重新入队执行。
// 注意:auto_tag / auto_scrape_landing / llm 这些 flag 当初没持久化到 tasks 表,
// 所以恢复只重跑核心搜索;打标/落地页可让用户事后手动 retag / scrape。
export function recoverPendingTasks() {
  const pending = db.prepare(`SELECT id, user_id, source FROM tasks WHERE status='pending' ORDER BY created_at ASC`).all();
  if (pending.length === 0) return;

  let requeued = 0;
  for (const t of pending) {
    const keyField = KEY_FIELD[t.source] || KEY_FIELD.searchapi;
    const apiKey = getUserKey(t.user_id, keyField);
    if (!apiKey) {
      db.prepare(`UPDATE tasks SET status='failed', error='重启恢复失败:API Key 缺失', finished_at=? WHERE id=?`).run(Date.now(), t.id);
      continue;
    }

    registerAbort(t.id);
    enqueueUserTask(t.user_id, async () => {
      try {
        await runSearchTask(t.id, apiKey, t.source);
        if (isAborted(t.id)) throw new Error('aborted');
        try { rebuildHeatForUser(t.user_id); } catch {}
      } catch (e) {
        const isAbort = e.message === 'aborted' || isAborted(t.id);
        db.prepare(`UPDATE tasks SET status='failed', error=?, finished_at=? WHERE id=?`).run(
          isAbort ? '用户中止' : (e.message || String(e)),
          Date.now(),
          t.id,
        );
        const row = db.prepare('SELECT * FROM tasks WHERE id=?').get(t.id);
        if (row) {
          bus.emit(TASK_EVT, {
            id: row.id, status: row.status,
            progress_done: row.progress_done, progress_total: row.progress_total,
            ads_count: row.ads_count, ads_new: row.ads_new, error: row.error,
          });
        }
      } finally {
        clearAbort(t.id);
      }
    });
    requeued++;
  }
  console.log(`[recover] 重新入队 ${requeued} 个 pending 任务(共 ${pending.length} 个)`);
}
