import app from '../hono/hono';
import result from '../model/result';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import orm from '../entity/orm';
import email from '../entity/email';
import account from '../entity/account';
import { isDel, emailConst } from '../const/entity-const';
import { and, desc, eq } from 'drizzle-orm';
import { EMAIL_LIST_TEXT_LEN } from '../lib/email-list-columns';
import emailUtils from '../utils/email-utils';
import rateLimit from '../utils/rate-limit';

// GET /token/email/latest?token=xxx&size=10
// 通过用户 Token 获取该用户最新收到的邮件列表。
app.get('/token/email/latest', async (c) => {
	// 限速：每 IP 每分钟最多 30 次请求
	if (!await rateLimit.check(c, 'token', 30, 60)) {
		throw new BizError(t('rateLimitExceeded'), 429);
	}

	const { token, size } = c.req.query();

	if (!token) {
		throw new BizError(t('publicTokenFail'), 401);
	}

	const userId = await c.env.kv.get('token_lookup:' + token);
	if (!userId) {
		throw new BizError(t('publicTokenFail'), 401);
	}

	const pageSize = Math.min(Math.max(Number(size) || 10, 1), 50);

	const list = await orm(c).select({
		emailId: email.emailId,
		sendEmail: email.sendEmail,
		name: email.name,
		subject: email.subject,
		toEmail: email.toEmail,
		toName: email.toName,
		type: email.type,
		createTime: email.createTime,
		unread: email.unread,
		text: email.text,
	}).from(email)
		.innerJoin(
			account,
			and(eq(account.accountId, email.accountId), eq(account.isDel, isDel.NORMAL))
		)
		.where(
			and(
				eq(email.userId, Number(userId)),
				eq(email.type, emailConst.type.RECEIVE),
				eq(email.isDel, isDel.NORMAL)
			)
		)
		.orderBy(desc(email.emailId))
		.limit(pageSize)
		.all();

	for (const item of list) {
		const raw = emailUtils.formatText(item.text) || '';
		item.listText = raw.replace(/\s+/g, ' ').trim().slice(0, EMAIL_LIST_TEXT_LEN);
		delete item.text;
	}

	return c.json(result.ok({ list, size: pageSize }));
});
