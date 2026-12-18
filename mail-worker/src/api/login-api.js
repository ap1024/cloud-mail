import app from '../hono/hono';
import loginService from '../service/login-service';
import result from '../model/result';
import userContext from '../security/user-context';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import rateLimit from '../utils/rate-limit';

app.post('/login', async (c) => {
	// 限速：每 IP 每分钟最多 10 次登录
	if (!await rateLimit.check(c, 'login', 10, 60)) {
		throw new BizError(t('rateLimitExceeded'), 429);
	}

	const token = await loginService.login(c, await c.req.json());
	return c.json(result.ok({ token: token }));
});

app.post('/register', async (c) => {
	// 限速：每 IP 每分钟最多 5 次注册
	if (!await rateLimit.check(c, 'register', 5, 60)) {
		throw new BizError(t('rateLimitExceeded'), 429);
	}

	const jwt = await loginService.register(c, await c.req.json());
	return c.json(result.ok(jwt));
});

app.delete('/logout', async (c) => {
	await loginService.logout(c, userContext.getUserId(c));
	return c.json(result.ok());
});

