import app from '../hono/hono';
import result from '../model/result';
import BizError from '../error/biz-error';
import { t } from '../i18n/i18n';
import orm from '../entity/orm';
import email from '../entity/email';
import account from '../entity/account';
import user from '../entity/user';
import { emailConst, isDel, userConst } from '../const/entity-const';
import KvConst from '../const/kv-const';
import { and, count, desc, eq, ne, sql } from 'drizzle-orm';
import emailUtils from '../utils/email-utils';
import rateLimit from '../utils/rate-limit';

// GET /token/email/latest?token=xxx&size=10&type=receive&email=xxx
// 通过用户 Token 获取该用户的邮件列表（默认最新收到的邮件）。
// Token 也可以放在请求头 Authorization: Bearer <token> 中，避免 URL 转义问题。

// 兼容多种写法：原样、URL 未编码时 + 被解析成空格、base64url 与标准 base64 互转、缺少填充符。
function tokenVariants(raw) {
	const list = [];
	const add = (value) => {
		if (value && !list.includes(value)) {
			list.push(value);
		}
	};

	const normalized = String(raw).trim();
	add(normalized);
	add(normalized.replace(/ /g, '+'));
	add(normalized.replace(/-/g, '+').replace(/_/g, '/'));
	add(normalized.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/'));
	add(normalized.replace(/ /g, '+').replace(/\+/g, '-').replace(/\//g, '_'));

	// 兼容客户端去掉或补上 base64 填充符（=）的情况
	for (const item of [...list]) {
		add(item.replace(/=+$/, ''));
		add(item.replace(/=+$/, '') + '==');
	}

	for (const item of [...list]) {
		if (!item.includes('=')) {
			const pad = (4 - (item.length % 4)) % 4;
			if (pad) add(item + '='.repeat(pad));
		}
	}

	return list;
}

async function lookupUserId(c, rawToken) {
	for (const variant of tokenVariants(rawToken)) {
		const userId = await c.env.kv.get(KvConst.TOKEN_LOOKUP + variant);
		if (userId) {
			return Number(userId);
		}
	}
	return null;
}

app.get('/token/email/latest', async (c) => {
	// 限速：每 IP 每分钟最多 60 次请求
	if (!await rateLimit.check(c, 'token', 60, 60)) {
		throw new BizError(t('rateLimitExceeded'), 429);
	}

	const query = c.req.query();
	let rawToken = query.token;

	if (!rawToken) {
		const authorization = c.req.header('authorization') || '';
		rawToken = authorization.replace(/^Bearer\s+/i, '').trim();
	}

	if (!rawToken) {
		throw new BizError(t('publicTokenFail'), 401);
	}

	const userId = await lookupUserId(c, rawToken);
	if (!userId) {
		throw new BizError(t('publicTokenFail'), 401);
	}

	// 校验用户状态：被删除或被封禁的账号不能继续通过 Token 读取邮件。
	const userRow = await orm(c).select({
		userId: user.userId,
		status: user.status,
		isDel: user.isDel
	}).from(user).where(eq(user.userId, userId)).get();

	if (!userRow || userRow.isDel === isDel.DELETE) {
		throw new BizError(t('notExistUser'), 404);
	}

	if (userRow.status === userConst.status.BAN) {
		throw new BizError(t('tokenUserBanned'), 403);
	}

	const pageSize = Math.min(Math.max(Number(query.size) || 10, 1), 100);
	const type = query.type || 'receive';

	const conditions = [
		eq(email.userId, userId),
		eq(email.isDel, isDel.NORMAL),
		ne(email.status, emailConst.status.SAVING)
	];

	if (type === 'receive') {
		conditions.push(eq(email.type, emailConst.type.RECEIVE));
	} else if (type === 'send') {
		conditions.push(eq(email.type, emailConst.type.SEND));
	}

	if (query.email) {
		const keyword = `%${String(query.email).trim()}%`;
		conditions.push(sql`(${email.toEmail} COLLATE NOCASE LIKE ${keyword} OR ${email.sendEmail} COLLATE NOCASE LIKE ${keyword})`);
	}

	if (query.unread === '1') {
		conditions.push(eq(email.unread, emailConst.unread.UNREAD));
	}

	const where = and(...conditions);

	const list = await orm(c).select({
		emailId: email.emailId,
		sendEmail: email.sendEmail,
		name: email.name,
		subject: email.subject,
		toEmail: email.toEmail,
		toName: email.toName,
		type: email.type,
		status: email.status,
		createTime: email.createTime,
		unread: email.unread,
		// 完整返回：text 为纯文本正文，content 为 HTML 原文（含标签）。
		text: email.text,
		content: email.content,
	}).from(email)
		.where(where)
		.orderBy(desc(email.emailId))
		.limit(pageSize)
		.all();

	// 正文里的内嵌图片存的是 {{domain}}+key 占位符，替换为可直接访问的 /oss/ 地址。
	const ossBase = new URL(c.req.url).origin + '/oss/';

	for (const item of list) {
		// 完整正文，不做任何截断
		item.text = emailUtils.formatText(item.text) || '';
		item.content = item.content
			? String(item.content).replace(/\{\{domain\}\}/g, ossBase)
			: '';
		// listText = 完整纯文本正文；text 为空（纯 HTML 邮件）时从 content 提取纯文本
		item.listText = item.text || emailUtils.htmlToListText(item.content);
	}

	// total 便于排查「Token 正常但查不到邮件」：为 0 说明该用户邮箱确实没有符合条件的邮件。
	const { total } = await orm(c).select({ total: count() }).from(email).where(where).get();

	return c.json(result.ok({ list, size: pageSize, total, type }));
});