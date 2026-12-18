import reqUtils from './req-utils';

// KV 限速：基于 IP + 操作类型的固定窗口计数器。
// 并发请求可能有微小竞态（同时读到 count=N-1 后都 +1），对限速场景可接受。
const rateLimit = {

	// 检查是否允许请求。返回 true=放行，false=已超限。
	async check(c, action, maxCount, windowSeconds) {
		const ip = reqUtils.getIp(c);
		const key = `rate:${action}:${ip}`;
		const data = await c.env.kv.get(key, { type: 'json' });

		if (data && data.count >= maxCount) {
			return false;
		}

		const newCount = data ? data.count + 1 : 1;
		await c.env.kv.put(key, JSON.stringify({ count: newCount }), { expirationTtl: windowSeconds });

		return true;
	},
};

export default rateLimit;
