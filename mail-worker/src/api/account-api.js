import app from '../hono/hono';
import accountService from '../service/account-service';
import userService from '../service/user-service';
import result from '../model/result';
import userContext from '../security/user-context';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';

app.get('/account/list', async (c) => {
	const list = await accountService.list(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok(list));
});

// 管理员专用：分页查询全部账号（支持关键字搜索），用于发件人选择。
app.get('/account/all', async (c) => {
	const userRow = await userService.selectById(c, userContext.getUserId(c));

	if (userRow.email !== c.env.admin) {
		throw new BizError(t('adminOnly'), 403);
	}

	const { text, num, size } = c.req.query();
	const data = await accountService.selectAllAccountPage(c, {
		text,
		num: Number(num) || 1,
		size: Number(size) || 10
	});
	return c.json(result.ok(data));
});

app.delete('/account/delete', async (c) => {
	await accountService.delete(c, c.req.query(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.post('/account/add', async (c) => {
	const account = await accountService.add(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok(account));
});

app.put('/account/setName', async (c) => {
	await accountService.setName(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.put('/account/setAllReceive', async (c) => {
	await accountService.setAllReceive(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});

app.put('/account/setAsTop', async (c) => {
	await accountService.setAsTop(c, await c.req.json(), userContext.getUserId(c));
	return c.json(result.ok());
});
