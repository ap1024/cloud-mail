import app from '../hono/hono';
import userService from '../service/user-service';
import result from '../model/result';
import userContext from '../security/user-context';
import accountService from '../service/account-service';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';

app.delete('/user/delete', async (c) => {
	await userService.physicsDelete(c, c.req.query());
	return c.json(result.ok());
});

app.put('/user/setPwd', async (c) => {
	await userService.setPwd(c, await c.req.json());
	return c.json(result.ok());
});

app.put('/user/setStatus', async (c) => {
	await userService.setStatus(c, await c.req.json());
	return c.json(result.ok());
});

app.put('/user/setType', async (c) => {
	await userService.setType(c, await c.req.json());
	return c.json(result.ok());
});

app.get('/user/list', async (c) => {
	const data = await userService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(data));
});

app.post('/user/add', async (c) => {
	await userService.add(c, await c.req.json());
	return c.json(result.ok());
});

app.put('/user/resetSendCount', async (c) => {
	await userService.resetSendCount(c, await c.req.json());
	return c.json(result.ok());
});

app.put('/user/restore', async (c) => {
	await userService.restore(c, await c.req.json());
	return c.json(result.ok());
});

app.get('/user/allAccount', async (c) => {
	const data = await accountService.allAccount(c, c.req.query());
	return c.json(result.ok(data));
});

app.delete('/user/deleteAccount', async (c) => {
	await accountService.physicsDelete(c, c.req.query());
	return c.json(result.ok());
});

// 管理员查看某个用户已生成的 Token（不存在时返回 hasToken=false，前端再决定是否生成）。
app.get('/user/token', async (c) => {
	const userRow = await userService.selectById(c, userContext.getUserId(c));

	if (userRow.email !== c.env.admin) {
		throw new BizError(t('adminOnly'), 403);
	}

	const { userId } = c.req.query();
	if (!userId) {
		throw new BizError(t('notExistUser'), 404);
	}

	const data = await userService.getUserToken(c, Number(userId));
	return c.json(result.ok(data ? { hasToken: true, ...data } : { hasToken: false }));
});

app.put('/user/createToken', async (c) => {
	const userRow = await userService.selectById(c, userContext.getUserId(c));

	if (userRow.email !== c.env.admin) {
		throw new BizError(t('adminOnly'), 403);
	}

	const { userId } = await c.req.json();
	const data = await userService.createUserToken(c, Number(userId));
	return c.json(result.ok({ hasToken: true, ...data }));
});


