import app from '../hono/hono';
import result from '../model/result';
import userContext from '../security/user-context';
import contactService from '../service/contact-service';

// 当前用户的最近联系人（收发记录汇总），用于发件地址联想。
app.get('/contact/recent', async (c) => {
	const { size } = c.req.query();
	const list = await contactService.recent(c, userContext.getUserId(c), size);
	return c.json(result.ok(list));
});